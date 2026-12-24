import { randomUUID } from "node:crypto";
import sharp, { type OutputInfo } from "sharp";
import { MAX_IMAGES } from "@re/shared";
import { aiLabel } from "./ai.js";
import type { Sql } from "./db.js";
import type { AppDeps } from "./deps.js";
import { loadMeta } from "./meta.js";
import { fingerprint, sharpness } from "./photos.js";
import { itemReason, sendBackIfLive } from "./review.js";
import { BUCKET_IMAGES } from "./storage.js";

export const BAD_PHOTO = { error: "Photos must be JPEG, PNG or WebP" };

/** LST-020: a file labelled as AI on a live listing sends it to review straight away. */
export async function backToReview(sql: Sql, kind: "image" | "video", itemId: number) {
  const r = await itemReason(sql, kind, itemId);
  if (r) await sendBackIfLive(sql, await loadMeta(sql), r.listingId, r.reason);
}

/**
 * LST-009, LST-016, LST-017, LST-020: checks and stores one photo, for the web upload and the chat (CHG-012).
 * The caller has checked that the listing belongs to the user.
 */
export async function addPhoto(d: AppDeps, id: number, userId: number, file: Buffer) {
  const sql = d.sql;
  const fmt = await sharp(file).metadata().then((m) => m.format, () => null);
  if (!fmt || !["jpeg", "png", "webp"].includes(fmt)) return BAD_PHOTO;
  const tooMany = { error: `A listing can have at most ${MAX_IMAGES} photos` };
  const [{ n }] = await sql`select count(*)::int as n from listing_images where listing_id = ${id}`;
  if (n >= MAX_IMAGES) return tooMany;

  let score: number, fp: string, full: { data: Buffer; info: OutputInfo }, thumb: Buffer;
  try {   // a damaged file passes the header check but fails to decode
    score = await sharpness(file);
    fp = await fingerprint(file);
    full = await sharp(file).rotate().resize(1920, 1920, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    thumb = await sharp(file).rotate().resize(640, 480, { fit: "cover" }).webp({ quality: 78 }).toBuffer();
  } catch { return BAD_PHOTO; }
  if (score < d.config.photoBlurMin) return { error: "This photo is too blurry. Please upload a sharper one." };

  const label = aiLabel(file);   // LST-020: read before re-encoding removes it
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
  if ("error" in out) return { error: out.error as string };
  if (out.img.aiStatus === "flagged") await backToReview(sql, "image", out.img.id);   // LST-020: a labelled file needs no queue
  d.checks.image(out.img.id);   // LST-020 in the background
  return { img: out.img };
}
