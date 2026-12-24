import type { Deps } from "./deps.js";
import { BUCKET_DOCS, BUCKET_IMAGES } from "./storage.js";

/** PRF-004, CAC-006: the account, its listings and every stored file. */
export async function deleteUser(d: Pick<Deps, "sql" | "store">, userId: number) {
  const imgs = await d.sql`select i.path, i.thumb_path from listing_images i join listings l on l.id = i.listing_id where l.user_id = ${userId}`;
  const vids = await d.sql`select v.path, v.poster_path from listing_videos v join listings l on l.id = v.listing_id where l.user_id = ${userId}`;
  const docs = await d.sql`select x.path from listing_documents x join listings l on l.id = x.listing_id where l.user_id = ${userId}`;
  await d.sql`delete from users where id = ${userId}`;   // cascades to sessions, listings and all their rows
  await d.store.remove(BUCKET_IMAGES, [...imgs.flatMap((i) => [i.path, i.thumbPath]), ...vids.flatMap((v) => [v.path, v.posterPath]).filter(Boolean)]);
  await d.store.remove(BUCKET_DOCS, docs.map((x) => x.path));
}
