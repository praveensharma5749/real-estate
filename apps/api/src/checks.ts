import { randomUUID } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import type { Deps } from "./deps.js";
import { loadMeta } from "./meta.js";
import { BUCKET_IMAGES } from "./storage.js";
import { COULD_NOT_RUN, itemReason, sendBackIfLive } from "./review.js";
import { extractFrames, processVideo, removeDir, tempDir, writeTemp } from "./video.js";

/**
 * ADR-0009: photo and video checks run in the background inside the API, one at a time (Gemini free-tier limits).
 * Results are saved on the photo or video row; a flag on a live listing sends it back to review (LST-020).
 */
export interface Checks {
  image(imageId: number): void;
  video(videoId: number, dir: string, input: string, duration: number): void;
  resume(): Promise<void>;
  idle(): Promise<void>;
}

export function createChecks(d: Deps, log: FastifyBaseLogger): Checks {
  const sql = d.sql;
  let chain: Promise<void> = Promise.resolve();
  const add = (job: () => Promise<void>) => {
    chain = chain.then(job).catch((e) => log.error({ err: e }, "background check failed"));
  };

  async function judge(frames: Buffer[], kind: "photo" | "video") {
    if (!d.aiChecker) return { status: "error", reason: COULD_NOT_RUN };
    try {
      const v = await d.aiChecker.judge(frames, kind);
      return v.ai ? { status: "flagged", reason: `Possibly AI-generated: ${v.reason}` } : { status: "clear", reason: v.reason || null };
    } catch (e) {
      log.warn({ err: e }, "AI check could not run");
      return { status: "error", reason: COULD_NOT_RUN };
    }
  }

  async function afterResult(kind: "image" | "video", id: number, status: string) {
    if (status !== "flagged" && status !== "error") return;
    const r = await itemReason(sql, kind, id);
    if (r) await sendBackIfLive(sql, await loadMeta(sql), r.listingId, r.reason);
  }

  async function checkImage(imageId: number) {
    const [img] = await sql`select path, ai_status from listing_images where id = ${imageId}`;
    if (!img) return;
    let status = img.aiStatus as string;
    if (status === "pending") {
      const data = await d.store.get(BUCKET_IMAGES, img.path);
      const v = data ? await judge([data], "photo") : { status: "error", reason: COULD_NOT_RUN };
      const [u] = await sql`update listing_images set ai_status = ${v.status}, ai_reason = ${v.reason} where id = ${imageId} and ai_status = 'pending' returning id`;
      if (!u) return;
      status = v.status;
    }
    await afterResult("image", imageId, status);
  }

  async function aiForVideo(videoId: number, frames: Buffer[]) {
    const [row] = await sql`select ai_status from listing_videos where id = ${videoId}`;
    if (!row) return;
    let status = row.aiStatus as string;
    if (status === "pending") {
      const v = await judge(frames, "video");
      await sql`update listing_videos set ai_status = ${v.status}, ai_reason = ${v.reason} where id = ${videoId}`;
      status = v.status;
    }
    await afterResult("video", videoId, status);
  }

  async function processOne(videoId: number, dir: string, input: string, duration: number) {
    try {
      const [row] = await sql`select listing_id from listing_videos where id = ${videoId}`;
      if (!row) return;
      let out;
      try { out = await processVideo(dir, input, duration); }
      catch (e) {
        log.warn({ err: e }, "video processing failed");
        await sql`update listing_videos set status = 'failed', error = 'The video could not be processed' where id = ${videoId}`;
        return;
      }
      const key = `${row.listingId}/${randomUUID()}`;
      const paths = [`${key}.mp4`, `${key}_poster.webp`];
      await d.store.put(BUCKET_IMAGES, paths[0], out.mp4, "video/mp4");
      await d.store.put(BUCKET_IMAGES, paths[1], out.poster, "image/webp");
      const [u] = await sql`update listing_videos set status = 'ready', path = ${paths[0]}, poster_path = ${paths[1]}, bytes = ${out.mp4.length},
        width = ${out.width}, height = ${out.height} where id = ${videoId} returning id`;
      if (!u) { await d.store.remove(BUCKET_IMAGES, paths); return; }   // removed while processing
      await aiForVideo(videoId, out.frames);
    } finally { await removeDir(dir); }
  }

  return {
    image: (id) => add(() => checkImage(id)),
    video: (id, dir, input, duration) => add(() => processOne(id, dir, input, duration)),
    async resume() {
      for (const i of await sql`select id from listing_images where ai_status = 'pending' order by id`) add(() => checkImage(i.id));
      await sql`update listing_videos set status = 'failed', error = 'Processing stopped. Upload the video again.' where status = 'processing'`;
      for (const v of await sql`select id, path, duration_sec from listing_videos where status = 'ready' and ai_status = 'pending'`) {
        add(async () => {
          const dir = await tempDir();
          try {
            const mp4 = await d.store.get(BUCKET_IMAGES, v.path);
            if (!mp4) return;
            const file = await writeTemp(dir, "v.mp4", mp4);
            await aiForVideo(v.id, await extractFrames(dir, file, Number(v.durationSec)));
          } finally { await removeDir(dir); }
        });
      }
    },
    async idle() {
      let seen: Promise<void>;
      do { seen = chain; await seen; } while (seen !== chain);
    },
  };
}
