import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { ListingInput } from "@re/shared";
import type { AppDeps } from "../deps.js";
import { requireUser } from "../auth.js";
import { codeOf, idOf, loadMeta } from "../meta.js";
import { CARD, CARD_FROM, checkPublish, load, prepare, save } from "../listings.js";
import { BUCKET_DOCS, BUCKET_IMAGES } from "../storage.js";
import { RESUBMITTED, findDuplicates, mediaState, normAddress, ownerComparisons, ownerReview, submitForReview } from "../review.js";
import type { Sql } from "../db.js";

const IdParam = z.object({ id: z.coerce.number().int().positive() });
const ListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["draft", "in_review", "changes_needed", "active", "inactive", "sold", "rented"]).optional(),
  purpose: z.enum(["sale", "rent", "lease"]).optional(),
  type: z.coerce.number().int().positive().optional(),
  category: z.enum(["residential", "commercial", "land"]).optional(),
  sort: z.enum(["updated", "newest", "oldest", "price_high", "price_low"]).default("updated"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export const PAGE_SIZE = 12;
const StatusBody = z.object({ status: z.enum(["active", "inactive", "sold", "rented"]), confirm: z.boolean().optional() });
const PublishBody = z.object({ confirm: z.boolean().optional() });
const WAITING = "This listing is waiting for review";

export async function listingRoutes(app: FastifyInstance, d: AppDeps) {
  const sql = d.sql;
  app.addHook("preHandler", async (req, reply) => {
    if (req.url.startsWith("/api/v1/listings")) return requireUser(req, reply);
  });

  /** MNG-005: the listing must belong to the user, else 404 (no hint that it exists). */
  async function owned(id: number, userId: number, reply: FastifyReply) {
    const [l] = await sql`select l.id, l.ref, l.status_id, l.purpose_id, l.possible_duplicate, l.published_at, l.created_at, l.updated_at
      from listings l where l.id = ${id} and l.user_id = ${userId}`;
    if (!l) { reply.code(404).send({ error: "Listing not found" }); return null; }
    return l;
  }

  // MNG-001/002
  app.get("/listings", async (req) => {
    const q = ListQuery.parse(req.query);
    const like = q.q ? `%${q.q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
    const where = sql`l.user_id = ${req.user!.id}
      ${q.status ? sql`and st.code = ${q.status}` : sql``}
      ${q.purpose ? sql`and pu.code = ${q.purpose}` : sql``}
      ${q.type ? sql`and l.type_id = ${q.type}` : sql``}
      ${q.category ? sql`and pc.code = ${q.category}` : sql``}
      ${like ? sql`and (l.title ilike ${like} or l.ref ilike ${like} or loc.name ilike ${like} or ci.name ilike ${like})` : sql``}`;
    const order = {
      updated: sql`l.updated_at desc`, newest: sql`l.created_at desc`, oldest: sql`l.created_at asc`,
      price_high: sql`coalesce(p.sale_price, p.monthly_rent) desc nulls last`, price_low: sql`coalesce(p.sale_price, p.monthly_rent) asc nulls last`,
    }[q.sort];
    const [{ total }] = await sql`select count(*)::int as total from ${CARD_FROM(sql)} where ${where}`;
    const items = await sql`select ${CARD(sql)} from ${CARD_FROM(sql)} where ${where} order by ${order}, l.id desc
      limit ${PAGE_SIZE} offset ${(q.page - 1) * PAGE_SIZE}`;
    return { items, total, page: q.page, pageSize: PAGE_SIZE };
  });

  // LST-001/002
  app.post("/listings", async (req, reply) => {
    const meta = await loadMeta(sql);
    const input = await prepare(sql, meta, ListingInput.parse(req.body ?? {}), req.user!.role);
    const id = await sql.begin(async (tx) => {
      const [l] = await tx`insert into listings (user_id, status_id) values (${req.user!.id}, ${idOf(meta.statuses, "draft")}) returning id`;
      await save(tx as any, meta, l.id, input);
      return l.id as number;
    });
    const [l] = await sql`select ref from listings where id = ${id}`;
    return reply.code(201).send({ id, ref: l.ref });
  });

  app.get("/listings/:id", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const l = await owned(id, req.user!.id, reply);
    if (!l) return;
    const meta = await loadMeta(sql);
    const data = await load(sql, meta, id);
    const [place] = await sql`select loc.name as locality_name, ci.id as city_id, ci.name as city_name, s.id as state_id, s.name as state_name,
        co.id as country_id, co.name as country_name
      from listing_locations lo join localities loc on loc.id = lo.locality_id join cities ci on ci.id = loc.city_id
      join states s on s.id = ci.state_id join countries co on co.id = s.country_id where lo.listing_id = ${id}`;
    const images = await sql`select id, width, height, is_cover, sort_order, ai_status, ai_reason from listing_images where listing_id = ${id} order by sort_order, id`;
    const [video] = await sql`select id, status, duration_sec::float8, ai_status, ai_reason, error from listing_videos where listing_id = ${id}`;
    const status = codeOf(meta.statuses, l.statusId);
    const documents = await sql`select x.id, x.document_type_id, t.name as type_name, x.original_name, x.mime, x.bytes, x.created_at
      from listing_documents x join document_types t on t.id = x.document_type_id where x.listing_id = ${id} order by x.id`;
    return {
      id, ref: l.ref, status, possibleDuplicate: l.possibleDuplicate, publishedAt: l.publishedAt, createdAt: l.createdAt, updatedAt: l.updatedAt,
      data, place: place ?? null, images, video: video ?? null, documents, review: await ownerReview(sql, id, status),
      publishErrors: await checkPublish(sql, meta, id, data, req.user!.role),
    };
  });

  // LST-002, MNG-004
  app.put("/listings/:id", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const l = await owned(id, req.user!.id, reply);
    if (!l) return;
    const meta = await loadMeta(sql);
    const input = await prepare(sql, meta, ListingInput.parse(req.body ?? {}), req.user!.role);
    const { confirm } = z.object({ confirm: z.string().optional() }).parse(req.query);
    let dup = { matches: [] as Awaited<ReturnType<typeof findDuplicates>>["matches"], reasons: [] as string[] };
    if (codeOf(meta.statuses, l.statusId) === "active") {
      const errors = await checkPublish(sql, meta, id, input, req.user!.role);
      if (errors.length) return reply.code(400).send({ errors, error: "An active listing must stay complete. Fix these or deactivate it first." });
      // MNG-004 / LST-021 / LST-022: an edit that moves a live listing onto another listing's address
      const [was] = await sql`select locality_id, address from listing_locations where listing_id = ${id}`;
      const moved = !was || was.localityId !== input.location.localityId || normAddress(was.address) !== normAddress(input.location.address);
      if (moved) dup = await findDuplicates(sql, id, req.user!.id, input);
      if (dup.matches.length && !confirm)
        return reply.code(409).send({ needsReview: { reasons: dup.reasons, ...(await duplicateView(input, dup.matches)) } });
    }
    await sql.begin(async (tx) => {
      await save(tx as any, meta, id, input);
      if (dup.matches.length) await submitForReview(tx as unknown as Sql, meta, id, "owner", dup.reasons, dup.matches.map((x) => x.id));
    });
    return { id, ref: l.ref, ...(dup.matches.length ? { status: "in_review" } : {}) };
  });

  /** LST-024: what the user sees about possible duplicates. */
  async function duplicateView(input: ListingInput, matches: Awaited<ReturnType<typeof findDuplicates>>["matches"]) {
    return { ownDuplicate: matches.some((x) => x.own), duplicates: await ownerComparisons(sql, await loadMeta(sql), input, matches) };
  }

  // LST-024: compare a listing tagged "Possibly duplicate" (owner only)
  app.get("/listings/:id/duplicates", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const l = await owned(id, req.user!.id, reply);
    if (!l) return;
    if (!l.possibleDuplicate) return { duplicates: [] };
    const meta = await loadMeta(sql);
    const data = await load(sql, meta, id);
    const { matches } = await findDuplicates(sql, id, req.user!.id, data);
    return { duplicates: await ownerComparisons(sql, meta, data, matches) };
  });

  // LST-013
  app.post("/listings/:id/publish", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const l = await owned(id, req.user!.id, reply);
    if (!l) return;
    const { confirm } = PublishBody.parse(req.body ?? {});
    return activate(id, req.user!.id, req.user!.role, confirm === true, reply);
  });

  /**
   * LST-013: complete → Active at once, unless a photo or the video is flagged (LST-020), another listing has the same
   * address (LST-021) or the admin asked for changes (MNG-006). Then the user first sees the reasons, and on confirm the
   * listing goes to In review.
   */
  async function activate(id: number, userId: number, role: "seller" | "broker", confirm: boolean, reply: FastifyReply) {
    const meta = await loadMeta(sql);
    const [cur] = await sql`select status_id from listings where id = ${id}`;
    const current = codeOf(meta.statuses, cur.statusId);
    if (current === "in_review") return reply.code(400).send({ error: "This listing is already waiting for review" });
    const data = await load(sql, meta, id);
    const errors = await checkPublish(sql, meta, id, data, role);
    const media = await mediaState(sql, id);
    if (media.videoFailed) errors.push({ field: "images", message: "The video could not be processed. Remove it or upload it again.", step: 6 } as any);
    if (errors.length) return reply.code(400).send({ errors });
    if (media.pending) return reply.code(409).send({ error: "Photo and video checks are still running. Try again in a minute." });
    const reasons = [...media.reasons];
    const dup = await findDuplicates(sql, id, userId, data);   // LST-021 / LST-022
    reasons.push(...dup.reasons);
    if (current === "changes_needed") reasons.push(RESUBMITTED);
    if (!reasons.length) {
      await sql`update listings set status_id = ${idOf(meta.statuses, "active")}, published_at = coalesce(published_at, now()) where id = ${id}`;
      return { status: "active" };
    }
    if (!confirm) return { status: current, needsReview: { reasons, ...(await duplicateView(data, dup.matches)) } };
    await sql.begin((tx) => submitForReview(tx as unknown as Sql, meta, id, "owner", reasons, dup.matches.map((x) => x.id)));
    return { status: "in_review", reasons };
  }

  // MNG-003
  app.post("/listings/:id/status", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const l = await owned(id, req.user!.id, reply);
    if (!l) return;
    const { status, confirm } = StatusBody.parse(req.body);
    const meta = await loadMeta(sql);
    const current = codeOf(meta.statuses, l.statusId);
    const purpose = codeOf(meta.purposes, l.purposeId);
    if (current === "in_review") return reply.code(400).send({ error: WAITING });            // MNG-003
    if (current === "changes_needed") return reply.code(400).send({ error: "Make the changes, then submit the listing again from Review & publish" });
    if (status === "active") return activate(id, req.user!.id, req.user!.role, confirm === true, reply);
    if (current === "draft") return reply.code(400).send({ error: "Publish the draft first" });
    if (status === "sold" && purpose !== "sale") return reply.code(400).send({ error: "Only a listing for sale can be marked sold" });
    if (status === "rented" && purpose === "sale") return reply.code(400).send({ error: "Only a listing for rent or lease can be marked rented" });
    await sql`update listings set status_id = ${idOf(meta.statuses, status)} where id = ${id}`;
    return { status };
  });

  // MNG-003 delete
  app.delete("/listings/:id", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const l = await owned(id, req.user!.id, reply);
    if (!l) return;
    const imgs = await sql`select path, thumb_path from listing_images where listing_id = ${id}`;
    const docs = await sql`select path from listing_documents where listing_id = ${id}`;
    const vids = await sql`select path, poster_path from listing_videos where listing_id = ${id}`;
    await sql`delete from listings where id = ${id}`;
    await d.store.remove(BUCKET_IMAGES, [...imgs.flatMap((i) => [i.path, i.thumbPath]), ...vids.flatMap((v) => [v.path, v.posterPath]).filter(Boolean)]);
    await d.store.remove(BUCKET_DOCS, docs.map((x) => x.path));
    return { ok: true };
  });

}
