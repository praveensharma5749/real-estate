import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import sharp, { type OutputInfo } from "sharp";
import { z } from "zod";
import { DOCUMENT_MIME, IMAGE_MIME, MAX_DOCUMENTS, MAX_IMAGES, MIN_IMAGES } from "@re/shared";
import type { AppDeps } from "../deps.js";
import { requireUser } from "../auth.js";
import { codeOf, loadMeta } from "../meta.js";
import { BUCKET_DOCS, BUCKET_IMAGES } from "../storage.js";
import { fingerprint, sharpness } from "../photos.js";
import { aiLabel } from "../ai.js";
import { itemReason, sendBackIfLive } from "../review.js";
import { VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS, VIDEO_MIME, probe, removeDir, tempDir, writeTemp } from "../video.js";

const Id = z.object({ id: z.coerce.number().int().positive() });
const ImageParams = z.object({ id: z.coerce.number().int().positive(), imageId: z.coerce.number().int().positive() });
const DocParams = z.object({ id: z.coerce.number().int().positive(), docId: z.coerce.number().int().positive() });
const TOO_BIG = "Each file must be 10 MB or less";

/** Reads the single uploaded file, or answers 400 with the reason. */
async function readUpload(req: FastifyRequest, reply: FastifyReply) {
  const file = await req.file().catch(() => undefined);
  if (!file) { reply.code(400).send({ error: "Choose a file to upload" }); return null; }
  try {
    const data = await file.toBuffer();
    return { data, mime: file.mimetype, name: file.filename };
  } catch (e: any) {
    if (e.code === "FST_REQ_FILE_TOO_LARGE") { reply.code(400).send({ error: TOO_BIG }); return null; }
    throw e;
  }
}

export function sendFile(reply: FastifyReply, data: Buffer | null | undefined, type: string, notFound: string) {
  if (!data) return reply.code(404).send({ error: notFound });
  return reply.header("content-type", type).header("cache-control", "private, max-age=86400").send(data);
}

/** LST-019: MP4 with byte ranges, so the browser can seek. */
export function sendVideo(req: FastifyRequest, reply: FastifyReply, data: Buffer | null | undefined) {
  if (!data) return reply.code(404).send({ error: "Video not found" });
  reply.header("content-type", "video/mp4").header("accept-ranges", "bytes").header("cache-control", "private, max-age=86400");
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
  if (!m || (m[1] === "" && m[2] === "")) return reply.send(data);
  const start = m[1] === "" ? Math.max(0, data.length - Number(m[2])) : Number(m[1]);
  const end = m[1] === "" || m[2] === "" ? data.length - 1 : Math.min(Number(m[2]), data.length - 1);
  if (start > end || start >= data.length) return reply.code(416).header("content-range", `bytes */${data.length}`).send();
  return reply.code(206).header("content-range", `bytes ${start}-${end}/${data.length}`).send(data.subarray(start, end + 1));
}

const sniff = (b: Buffer) =>
  b.subarray(0, 4).toString("latin1") === "%PDF" ? "application/pdf"
  : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg"
  : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png"
  : null;

export async function fileRoutes(app: FastifyInstance, d: AppDeps) {
  const sql = d.sql;
  /** LST-020: a file labelled as AI on a live listing sends it to review straight away. */
  const backToReview = async (kind: "image" | "video", itemId: number) => {
    const r = await itemReason(sql, kind, itemId);
    if (r) await sendBackIfLive(sql, await loadMeta(sql), r.listingId, r.reason);
  };
  const auth = { preHandler: requireUser };
  const ownedListing = async (id: number, userId: number, reply: FastifyReply) => {
    const [l] = await sql`select id, status_id from listings where id = ${id} and user_id = ${userId}`;
    if (!l) reply.code(404).send({ error: "Listing not found" });
    return l ?? null;
  };

  // LST-009 upload: re-encode to WebP (drops EXIF/GPS), max 1920 px, plus a 640×480 thumbnail.
  // LST-017 refuse blurry photos; LST-016 refuse a photo this user already has on any of their listings.
  app.post("/listings/:id/images", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    if (!(await ownedListing(id, req.user!.id, reply))) return;
    const up = await readUpload(req, reply);
    if (!up) return;
    const badType = { error: "Photos must be JPEG, PNG or WebP" };
    if (!IMAGE_MIME.includes(up.mime)) return reply.code(400).send(badType);
    const fmt = await sharp(up.data).metadata().then((m) => m.format, () => null);
    if (!fmt || !["jpeg", "png", "webp"].includes(fmt)) return reply.code(400).send(badType);
    const tooMany = { error: `A listing can have at most ${MAX_IMAGES} photos` };
    const [{ n }] = await sql`select count(*)::int as n from listing_images where listing_id = ${id}`;
    if (n >= MAX_IMAGES) return reply.code(400).send(tooMany);

    let score: number, fp: string, full: { data: Buffer; info: OutputInfo }, thumb: Buffer;
    try {   // a damaged file passes the header check but fails to decode
      score = await sharpness(up.data);
      fp = await fingerprint(up.data);
      full = await sharp(up.data).rotate().resize(1920, 1920, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
      thumb = await sharp(up.data).rotate().resize(640, 480, { fit: "cover" }).webp({ quality: 78 }).toBuffer();
    } catch { return reply.code(400).send(badType); }
    if (score < d.config.photoBlurMin) return reply.code(400).send({ error: "This photo is too blurry. Please upload a sharper one." });

    const label = aiLabel(up.data);   // LST-020: read before re-encoding removes it
    const userId = req.user!.id;
    const stored: string[] = [];
    const out = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${userId})`;   // one upload at a time per user, so two copies cannot both pass
      const [{ n: now }] = await tx`select count(*)::int as n from listing_images where listing_id = ${id}`;
      if (now >= MAX_IMAGES) return tooMany;
      const [dup] = await tx`select l.id, l.ref from listing_images i join listings l on l.id = i.listing_id
        where l.user_id = ${userId} and i.fingerprint is not null
          and bit_count(i.fingerprint # ${fp}::bit(64)) <= ${d.config.photoDupMaxDist}
        order by (l.id = ${id}) desc limit 1`;
      if (dup) return { error: dup.id === id ? "This photo is already on this listing" : `You have already used this photo on listing ${dup.ref}` };
      const key = `${id}/${randomUUID()}`;
      stored.push(`${key}.webp`, `${key}_t.webp`);
      await d.store.put(BUCKET_IMAGES, `${key}.webp`, full.data, "image/webp");
      await d.store.put(BUCKET_IMAGES, `${key}_t.webp`, thumb, "image/webp");
      const [img] = await tx`insert into listing_images (listing_id, path, thumb_path, width, height, bytes, sort_order, is_cover, fingerprint, sharpness, ai_status, ai_reason)
        values (${id}, ${`${key}.webp`}, ${`${key}_t.webp`}, ${full.info.width}, ${full.info.height}, ${full.data.length},
          (select coalesce(max(sort_order), -1) + 1 from listing_images where listing_id = ${id}),
          not exists (select 1 from listing_images where listing_id = ${id} and is_cover), ${fp}::bit(64), ${score},
          ${label ? "flagged" : "pending"}, ${label})
        returning id, width, height, is_cover, sort_order, ai_status, ai_reason`;
      await tx`update listings set updated_at = now() where id = ${id}`;
      return { img };
    }).catch(async (e) => {   // nothing is kept when the upload fails part-way
      await d.store.remove(BUCKET_IMAGES, stored).catch(() => {});
      throw e;
    });
    if ("error" in out) return reply.code(400).send({ error: out.error });
    if (out.img.aiStatus === "flagged") await backToReview("image", out.img.id);   // LST-020: a labelled file needs no queue
    d.checks.image(out.img.id);   // LST-020 in the background
    return reply.code(201).send(out.img);
  });

  app.delete("/listings/:id/images/:imageId", auth, async (req, reply) => {
    const { id, imageId } = ImageParams.parse(req.params);
    const l = await ownedListing(id, req.user!.id, reply);
    if (!l) return;
    const [img] = await sql`select path, thumb_path, is_cover from listing_images where id = ${imageId} and listing_id = ${id}`;
    if (!img) return reply.code(404).send({ error: "Photo not found" });
    const meta = await loadMeta(sql);
    const [{ n }] = await sql`select count(*)::int as n from listing_images where listing_id = ${id}`;
    if (codeOf(meta.statuses, l.statusId) === "active" && n <= MIN_IMAGES)
      return reply.code(400).send({ error: `An active listing needs at least ${MIN_IMAGES} photos. Add another photo first or deactivate the listing.` });
    await sql.begin(async (tx) => {
      await tx`delete from listing_images where id = ${imageId}`;
      if (img.isCover) await tx`update listing_images set is_cover = true where id =
        (select id from listing_images where listing_id = ${id} order by sort_order, id limit 1)`;
    });
    await d.store.remove(BUCKET_IMAGES, [img.path, img.thumbPath]);
    return { ok: true };
  });

  app.put("/listings/:id/images/order", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    if (!(await ownedListing(id, req.user!.id, reply))) return;
    const { ids } = z.object({ ids: z.array(z.number().int().positive()).max(MAX_IMAGES) }).parse(req.body);
    const have = (await sql`select id from listing_images where listing_id = ${id}`).map((r) => r.id as number);
    if (ids.length !== have.length || new Set(ids).size !== ids.length || !ids.every((x) => have.includes(x)))
      return reply.code(400).send({ error: "The order must list every photo of this listing once" });
    await sql.begin(async (tx) => { for (const [i, imgId] of ids.entries()) await tx`update listing_images set sort_order = ${i} where id = ${imgId}`; });
    return { ok: true };
  });

  app.put("/listings/:id/images/:imageId/cover", auth, async (req, reply) => {
    const { id, imageId } = ImageParams.parse(req.params);
    if (!(await ownedListing(id, req.user!.id, reply))) return;
    if (!(await sql`select 1 from listing_images where id = ${imageId} and listing_id = ${id}`).length)
      return reply.code(404).send({ error: "Photo not found" });
    await sql.begin(async (tx) => {
      await tx`update listing_images set is_cover = false where listing_id = ${id} and is_cover`;
      await tx`update listing_images set is_cover = true where id = ${imageId}`;
    });
    return { ok: true };
  });

  // LST-019 one video per listing: checked here (type, length), converted in the background
  app.post("/listings/:id/video", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    if (!(await ownedListing(id, req.user!.id, reply))) return;
    const file = await req.file({ limits: { fileSize: VIDEO_MAX_BYTES + 1, files: 1 } }).catch(() => undefined);
    if (!file) return reply.code(400).send({ error: "Choose a video to upload" });
    let data: Buffer;
    try { data = await file.toBuffer(); }
    catch (e: any) {
      if (e.code === "FST_REQ_FILE_TOO_LARGE") return reply.code(400).send({ error: "Each video must be 100 MB or less" });
      throw e;
    }
    if ((await sql`select 1 from listing_videos where listing_id = ${id}`).length) return reply.code(400).send({ error: "Remove the current video first" });
    const badType = { error: "Videos must be MP4, MOV or WebM" };
    if (!VIDEO_MIME.includes(file.mimetype)) return reply.code(400).send(badType);
    const dir = await tempDir();
    let queued = false;
    try {
      const input = await writeTemp(dir, "in", data);
      const info = await probe(input);
      if (!info) return reply.code(400).send(badType);
      if (info.duration > VIDEO_MAX_SECONDS + 0.5) return reply.code(400).send({ error: "The video must be 2 minutes or shorter" });
      const label = aiLabel(data);
      const [v] = await sql`insert into listing_videos (listing_id, duration_sec, bytes, ai_status, ai_reason)
        values (${id}, ${Math.round(info.duration * 10) / 10}, ${data.length}, ${label ? "flagged" : "pending"}, ${label})
        on conflict (listing_id) do nothing returning id, status, duration_sec::float8`;
      if (!v) return reply.code(400).send({ error: "Remove the current video first" });
      await sql`update listings set updated_at = now() where id = ${id}`;
      if (label) await backToReview("video", v.id);
      d.checks.video(v.id, dir, input, info.duration);
      queued = true;
      return reply.code(201).send(v);
    } finally { if (!queued) await removeDir(dir); }
  });

  app.delete("/listings/:id/video", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    if (!(await ownedListing(id, req.user!.id, reply))) return;
    const [v] = await sql`delete from listing_videos where listing_id = ${id} returning path, poster_path`;
    if (!v) return reply.code(404).send({ error: "Video not found" });
    await d.store.remove(BUCKET_IMAGES, [v.path, v.posterPath].filter(Boolean));
    return { ok: true };
  });

  app.get("/videos/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [v] = await sql`select v.path from listing_videos v join listings l on l.id = v.listing_id
      where v.id = ${id} and l.user_id = ${req.user!.id} and v.status = 'ready'`;
    return sendVideo(req, reply, v && (await d.store.get(BUCKET_IMAGES, v.path)));
  });
  app.get("/videos/:id/poster", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [v] = await sql`select v.poster_path from listing_videos v join listings l on l.id = v.listing_id
      where v.id = ${id} and l.user_id = ${req.user!.id} and v.status = 'ready'`;
    return sendFile(reply, v && (await d.store.get(BUCKET_IMAGES, v.posterPath)), "image/webp", "Video not found");
  });

  app.get("/images/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const thumb = (req.query as { size?: string }).size === "thumb";
    const [img] = await sql`select i.path, i.thumb_path from listing_images i join listings l on l.id = i.listing_id
      where i.id = ${id} and l.user_id = ${req.user!.id}`;
    const data = img && (await d.store.get(BUCKET_IMAGES, thumb ? img.thumbPath : img.path));
    if (!data) return reply.code(404).send({ error: "Photo not found" });
    return reply.header("content-type", "image/webp").header("cache-control", "private, max-age=86400").send(data);
  });

  // LST-010 documents (private)
  app.post("/listings/:id/documents", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    if (!(await ownedListing(id, req.user!.id, reply))) return;
    const { typeId } = z.object({ typeId: z.coerce.number().int().positive() }).parse(req.query);
    const meta = await loadMeta(sql);
    if (!meta.documentTypes.some((t) => t.id === typeId)) return reply.code(400).send({ error: "Choose the document type" });
    const up = await readUpload(req, reply);
    if (!up) return;
    const real = sniff(up.data);
    if (!DOCUMENT_MIME.includes(up.mime) || !real) return reply.code(400).send({ error: "Documents must be PDF, JPEG or PNG" });
    const [{ n }] = await sql`select count(*)::int as n from listing_documents where listing_id = ${id}`;
    if (n >= MAX_DOCUMENTS) return reply.code(400).send({ error: `A listing can have at most ${MAX_DOCUMENTS} documents` });
    const path = `${id}/${randomUUID()}`;
    await d.store.put(BUCKET_DOCS, path, up.data, real);
    const name = up.name.replace(/[^\w.\- ()]/g, "_").slice(0, 120) || "document";
    const [doc] = await sql`insert into listing_documents (listing_id, document_type_id, path, original_name, mime, bytes)
      values (${id}, ${typeId}, ${path}, ${name}, ${real}, ${up.data.length}) returning id, document_type_id, original_name, mime, bytes, created_at`;
    return reply.code(201).send(doc);
  });

  app.delete("/listings/:id/documents/:docId", auth, async (req, reply) => {
    const { id, docId } = DocParams.parse(req.params);
    if (!(await ownedListing(id, req.user!.id, reply))) return;
    const [doc] = await sql`delete from listing_documents where id = ${docId} and listing_id = ${id} returning path`;
    if (!doc) return reply.code(404).send({ error: "Document not found" });
    await d.store.remove(BUCKET_DOCS, [doc.path]);
    return { ok: true };
  });

  app.get("/documents/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [doc] = await sql`select x.path, x.mime, x.original_name from listing_documents x join listings l on l.id = x.listing_id
      where x.id = ${id} and l.user_id = ${req.user!.id}`;
    const data = doc && (await d.store.get(BUCKET_DOCS, doc.path));
    if (!data) return reply.code(404).send({ error: "Document not found" });
    return reply.header("content-type", doc.mime).header("cache-control", "private, no-store")
      .header("x-content-type-options", "nosniff")
      .header("content-disposition", `inline; filename="${doc.originalName}"`).send(data);
  });
}
