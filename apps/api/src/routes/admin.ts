import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppDeps } from "../deps.js";
import type { Sql } from "../db.js";
import { DUMMY_HASH, hashPassword, recordFailure, sha256, tooManyFailures, verifyPassword } from "../auth.js";
import { codeOf, idOf, loadMeta } from "../meta.js";
import { CARD, CARD_FROM, load } from "../listings.js";
import { BUCKET_DOCS, BUCKET_IMAGES } from "../storage.js";
import { COULD_NOT_RUN, DUP, REJECT_REASONS, RESUBMITTED, adminComparisons, findDuplicates } from "../review.js";
import { sendFile, sendVideo } from "./files.js";

export const ADMIN_COOKIE = "asid";
const ADMIN_SESSION_HOURS = 12;
export interface SessionAdmin { id: number; username: string; sessionHash: string }
declare module "fastify" { interface FastifyRequest { admin: SessionAdmin | null } }

/** ADM-001: the admin account comes from the settings; there is no sign-up. */
export async function ensureAdmin(d: AppDeps) {
  const { username, password } = d.config.admin;
  const [a] = await d.sql`select id, password_hash from admins where username = ${username}`;
  if (!a) await d.sql`insert into admins (username, password_hash) values (${username}, ${await hashPassword(password)})`;
  else if (!(await verifyPassword(password, a.passwordHash))) await d.sql`update admins set password_hash = ${await hashPassword(password)} where id = ${a.id}`;
  // any other admin account (e.g. the old local "admin" after ADMIN_USERNAME changed) can no longer sign in; its history stays
  await d.sql`update admins set password_hash = ${await hashPassword(randomBytes(32).toString("base64url"))} where username <> ${username}`;
}

export async function adminSession(sql: Sql, sid: string | undefined): Promise<SessionAdmin | null> {
  if (!sid) return null;
  const h = sha256(sid);
  const [a] = await sql`select a.id, a.username from admin_sessions s join admins a on a.id = s.admin_id where s.id_hash = ${h} and s.expires_at > now()`;
  return a ? { id: a.id, username: a.username, sessionHash: h } : null;
}

async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!req.admin) return reply.code(401).send({ error: "Please log in" });
}

const kindsOf = (reasons: string[], possibleDuplicate: boolean) => {
  const k = new Set<string>();
  if (possibleDuplicate) k.add("duplicate");          // ADM-007: until the admin clears it
  for (const r of reasons) {
    if (r.startsWith(DUP) || r === "Another listing has this address") continue;
    if (r.endsWith(COULD_NOT_RUN)) k.add("check_failed");
    else if (r === RESUBMITTED) k.add("resubmitted");
    else k.add("ai");
  }
  return [...k];
};

/** ADM-005 / ADM-011: one account row with broker details, decision history and number of listings. */
const ACCOUNT = (sql: Sql) => sql`u.id, r.code as role, u.full_name, u.email, u.mobile, u.created_at, u.approval_status, u.approval_reason,
  b.agency_name, b.business_address, ci.name as city_name, b.business_phone, b.business_email, b.rera_agent_number,
  (select count(*)::int from listings x where x.user_id = u.id) as listing_count,
  coalesce((select json_agg(json_build_object('action', x.action, 'reason', x.reason, 'createdAt', x.created_at, 'adminUsername', a.username) order by x.id)
    from account_reviews x join admins a on a.id = x.admin_id where x.user_id = u.id), '[]') as history`;
const ACCOUNT_FROM = (sql: Sql) => sql`users u join roles r on r.id = u.role_id left join broker_profiles b on b.user_id = u.id left join cities ci on ci.id = b.city_id`;

const Id = z.object({ id: z.coerce.number().int().positive() });
const PAGE = 20;

export async function adminRoutes(app: FastifyInstance, d: AppDeps) {
  const sql = d.sql;

  // ADM-001
  app.post("/admin/auth/login", async (req, reply) => {
    const { username, password } = z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(200) }).parse(req.body);
    const keys = [`admin:${username.toLowerCase()}`, `ip:${req.ip}`];
    if (await tooManyFailures(sql, keys)) return reply.code(429).send({ error: "Too many attempts. Try again in 15 minutes." });
    const [a] = await sql`select id, username, password_hash from admins where username = ${username}`;
    const ok = await verifyPassword(password, a?.passwordHash ?? DUMMY_HASH);
    if (!a || !ok) { await recordFailure(sql, keys); return reply.code(401).send({ error: "Username or password is incorrect" }); }
    const sid = randomBytes(32).toString("base64url");
    await sql`insert into admin_sessions (id_hash, admin_id, expires_at) values (${sha256(sid)}, ${a.id}, now() + make_interval(hours => ${ADMIN_SESSION_HOURS}))`;
    reply.setCookie(ADMIN_COOKIE, sid, { httpOnly: true, sameSite: "strict", path: "/", secure: d.config.production, maxAge: ADMIN_SESSION_HOURS * 3600 });
    return { admin: { username: a.username } };
  });
  app.post("/admin/auth/logout", async (req, reply) => {
    if (req.admin) await sql`delete from admin_sessions where id_hash = ${req.admin.sessionHash}`;
    reply.clearCookie(ADMIN_COOKIE, { path: "/" });
    return { ok: true };
  });
  app.get("/admin/auth/session", async (req) => ({ admin: req.admin ? { username: req.admin.username } : null }));

  const auth = { preHandler: requireAdmin };

  // ADM-002 queue
  app.get("/admin/reviews", auth, async (req) => {
    const q = z.object({
      status: z.enum(["in_review", "changes_needed", "approved"]).default("in_review"),
      reason: z.enum(["ai", "duplicate", "check_failed", "resubmitted"]).optional(),
      page: z.coerce.number().int().min(1).max(1000).default(1),
    }).parse(req.query);
    const meta = await loadMeta(sql);
    const action = q.status === "in_review" ? "submitted" : q.status === "changes_needed" ? "rejected" : "approved";
    const rows = await sql`select l.id, l.ref, l.title, s.code as status, l.possible_duplicate, u.full_name as owner_name, ro.code as owner_role,
        loc.name as locality_name, ci.name as city_name, r.reasons, r.note, r.created_at as at
      from listings l join listing_statuses s on s.id = l.status_id join users u on u.id = l.user_id join roles ro on ro.id = u.role_id
        left join listing_locations lo on lo.listing_id = l.id left join localities loc on loc.id = lo.locality_id left join cities ci on ci.id = loc.city_id
        join lateral (select reasons, note, action, created_at from listing_reviews where listing_id = l.id order by id desc limit 1) r on r.action = ${action}
      where ${q.status === "approved" ? sql`l.status_id = ${idOf(meta.statuses, "active")}` : sql`s.code = ${q.status}`}
      order by r.created_at ${q.status === "in_review" ? sql`asc` : sql`desc`}, l.id
      limit 1000`;
    const items = rows.map((r) => ({ ...r, kinds: q.status === "in_review" ? kindsOf(r.reasons, r.possibleDuplicate) : [] }))
      .filter((r) => !q.reason || r.kinds.includes(q.reason));
    return { items: items.slice((q.page - 1) * PAGE, q.page * PAGE), total: items.length, page: q.page, pageSize: PAGE };
  });

  // ADM-002 review page
  app.get("/admin/listings/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [l] = await sql`select l.id, l.ref, l.status_id, l.user_id, l.possible_duplicate, l.published_at, l.created_at, l.updated_at,
        u.full_name, u.email, u.mobile, ro.code as role, b.agency_name, b.rera_agent_number
      from listings l join users u on u.id = l.user_id join roles ro on ro.id = u.role_id left join broker_profiles b on b.user_id = u.id
      where l.id = ${id}`;
    if (!l) return reply.code(404).send({ error: "Listing not found" });
    const meta = await loadMeta(sql);
    const data = await load(sql, meta, id);
    const [place] = await sql`select loc.name as locality_name, ci.name as city_name, s.name as state_name
      from listing_locations lo join localities loc on loc.id = lo.locality_id join cities ci on ci.id = loc.city_id join states s on s.id = ci.state_id
      where lo.listing_id = ${id}`;
    const images = await sql`select id, width, height, is_cover, sort_order, ai_status, ai_reason from listing_images where listing_id = ${id} order by sort_order, id`;
    const [video] = await sql`select id, status, duration_sec::float8, ai_status, ai_reason, error from listing_videos where listing_id = ${id}`;
    const documents = await sql`select x.id, t.name as type_name, x.original_name, x.mime, x.bytes from listing_documents x
      join document_types t on t.id = x.document_type_id where x.listing_id = ${id} order by x.id`;
    const history = await sql`select r.action, r.actor, r.reasons, r.note, r.created_at, a.username as admin_username
      from listing_reviews r left join admins a on a.id = r.admin_id where r.listing_id = ${id} order by r.id`;
    const duplicates = l.possibleDuplicate
      ? await adminComparisons(sql, meta, data, (await findDuplicates(sql, id, l.userId, data)).matches) : [];
    return {
      id, ref: l.ref, status: codeOf(meta.statuses, l.statusId), possibleDuplicate: l.possibleDuplicate, publishedAt: l.publishedAt, createdAt: l.createdAt, updatedAt: l.updatedAt,
      owner: { id: l.userId, fullName: l.fullName, role: l.role, email: l.email, mobile: l.mobile, agencyName: l.agencyName ?? null, reraAgentNumber: l.reraAgentNumber ?? null },
      data, place: place ?? null, images, video: video ?? null, documents, history, duplicates,
    };
  });

  // ADM-003
  app.post("/admin/listings/:id/approve", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const meta = await loadMeta(sql);
    const done = await sql.begin(async (tx) => {
      const [u] = await tx`update listings set status_id = ${idOf(meta.statuses, "active")}, published_at = now(), possible_duplicate = false
        where id = ${id} and status_id = ${idOf(meta.statuses, "in_review")} returning id`;
      if (u) await tx`insert into listing_reviews (listing_id, action, actor, admin_id) values (${id}, 'approved', 'admin', ${req.admin!.id})`;
      return !!u;
    });
    if (!done) return reply.code(409).send({ error: "This listing is no longer waiting for review" });
    await tellListing(req, id, "listing_approved");
    return { status: "active" };
  });

  // ADM-007: only the admin clears the tag; the pairs are never flagged again; the listing stays where it is.
  // A matched listing that was tagged only because of this pair loses its tag too (recorded in its history).
  app.post("/admin/listings/:id/not-duplicate", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const meta = await loadMeta(sql);
    const done = await sql.begin(async (t) => {
      const tx = t as unknown as Sql;
      const [l] = await tx`select user_id, possible_duplicate from listings where id = ${id} for update`;
      if (!l) return "missing";
      if (!l.possibleDuplicate) return "not_tagged";
      const { matches } = await findDuplicates(tx, id, l.userId, await load(tx, meta, id));
      for (const x of matches)
        await tx`insert into duplicate_clears (listing_id, other_id, admin_id) values (${Math.min(id, x.id)}, ${Math.max(id, x.id)}, ${req.admin!.id})
          on conflict do nothing`;
      await tx`update listings set possible_duplicate = false where id = ${id}`;
      await tx`insert into listing_reviews (listing_id, action, actor, admin_id, duplicate_ids) values (${id}, 'not_duplicate', 'admin', ${req.admin!.id}, ${matches.map((x) => x.id)})`;
      for (const x of matches) {
        const [o] = await tx`select user_id from listings where id = ${x.id} and possible_duplicate for update`;
        if (!o || (await findDuplicates(tx, x.id, o.userId, await load(tx, meta, x.id))).matches.length) continue;
        await tx`update listings set possible_duplicate = false where id = ${x.id}`;
        await tx`insert into listing_reviews (listing_id, action, actor, admin_id, duplicate_ids) values (${x.id}, 'not_duplicate', 'admin', ${req.admin!.id}, ${[id]})`;
      }
      return "ok";
    });
    if (done === "missing") return reply.code(404).send({ error: "Listing not found" });
    if (done === "not_tagged") return reply.code(409).send({ error: "This listing is not marked as a possible duplicate" });
    return { possibleDuplicate: false };
  });

  // ADM-009 overview
  app.get("/admin/overview", auth, async () => {
    const [counts] = await sql`select
        (select count(*)::int from listings l join listing_statuses s on s.id = l.status_id where s.code = 'in_review') as in_review,
        (select count(*)::int from listings l join listing_statuses s on s.id = l.status_id where s.code = 'in_review' and l.possible_duplicate) as possible_duplicate,
        (select count(*)::int from users where approval_status = 'pending') as accounts_pending,
        (select count(*)::int from listings l join listing_statuses s on s.id = l.status_id where s.code = 'active') as active,
        (select count(*)::int from listings) as listings,
        (select count(*)::int from users) as users`;
    const reviews = await sql`select l.id, l.ref, l.title, l.possible_duplicate, r.reasons, r.created_at as at
      from listings l join listing_statuses s on s.id = l.status_id
        join lateral (select reasons, created_at from listing_reviews where listing_id = l.id and action = 'submitted' order by id desc limit 1) r on true
      where s.code = 'in_review' order by r.created_at, l.id limit 5`;
    const accounts = await sql`select u.id, u.full_name, r.code as role, u.created_at from users u join roles r on r.id = u.role_id
      where u.approval_status = 'pending' order by u.created_at, u.id limit 5`;
    return { counts, reviews: reviews.map((r) => ({ ...r, kinds: kindsOf(r.reasons, r.possibleDuplicate) })), accounts };
  });

  // ADM-010 all listings (read only)
  app.get("/admin/listings", auth, async (req) => {
    const q = z.object({
      q: z.string().trim().max(100).optional(),
      status: z.enum(["draft", "in_review", "changes_needed", "active", "inactive", "sold", "rented"]).optional(),
      cityId: z.coerce.number().int().positive().optional(),
      tag: z.enum(["duplicate", "ai"]).optional(),
      page: z.coerce.number().int().min(1).max(10000).default(1),
    }).parse(req.query);
    const like = q.q ? `%${q.q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
    const aiFlag = sql`exists (select 1 from listing_images i where i.listing_id = l.id and i.ai_status in ('flagged', 'error'))
      or exists (select 1 from listing_videos v where v.listing_id = l.id and v.ai_status in ('flagged', 'error'))`;
    const from = sql`${CARD_FROM(sql)} join users u on u.id = l.user_id join roles ro on ro.id = u.role_id`;
    const where = sql`true
      ${q.status ? sql`and st.code = ${q.status}` : sql``}
      ${q.cityId ? sql`and ci.id = ${q.cityId}` : sql``}
      ${q.tag === "duplicate" ? sql`and l.possible_duplicate` : q.tag === "ai" ? sql`and (${aiFlag})` : sql``}
      ${like ? sql`and (l.ref ilike ${like} or l.title ilike ${like} or u.full_name ilike ${like})` : sql``}`;
    const [{ total }] = await sql`select count(*)::int as total from ${from} where ${where}`;
    const items = await sql`select ${CARD(sql)}, u.full_name as owner_name, ro.code as owner_role, (${aiFlag}) as ai_flag
      from ${from} where ${where} order by l.created_at desc, l.id desc limit ${PAGE} offset ${(q.page - 1) * PAGE}`;
    const cities = await sql`select distinct ci.id, ci.name from listing_locations lo join localities loc on loc.id = lo.locality_id
      join cities ci on ci.id = loc.city_id order by ci.name`;
    return { items, total, page: q.page, pageSize: PAGE, cities };
  });

  app.post("/admin/listings/:id/reject", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const body = z.object({ reasons: z.array(z.enum(REJECT_REASONS)).max(REJECT_REASONS.length).default([]), note: z.string().trim().max(1000).optional() }).parse(req.body ?? {});
    const note = body.note || null;
    if (!body.reasons.length && !note) return reply.code(400).send({ errors: [{ field: "reasons", message: "Choose at least one reason or write a note" }] });
    const meta = await loadMeta(sql);
    const done = await sql.begin(async (tx) => {
      const [u] = await tx`update listings set status_id = ${idOf(meta.statuses, "changes_needed")}
        where id = ${id} and status_id = ${idOf(meta.statuses, "in_review")} returning id`;
      if (u) await tx`insert into listing_reviews (listing_id, action, actor, admin_id, reasons, note)
        values (${id}, 'rejected', 'admin', ${req.admin!.id}, ${[...new Set(body.reasons)]}, ${note})`;
      return !!u;
    });
    if (!done) return reply.code(409).send({ error: "This listing is no longer waiting for review" });
    await tellListing(req, id, "listing_changes_needed", [...new Set(body.reasons), note].filter(Boolean).join("; "));
    return { status: "changes_needed" };
  });

  /** CLS-008: the same for a decision about a listing. */
  async function tellListing(req: FastifyRequest, listingId: number, template: "listing_approved" | "listing_changes_needed", why?: string) {
    try {
      const [l] = await sql`select l.ref, l.user_id, (select max(id) from listing_reviews where listing_id = l.id) as review from listings l where l.id = ${listingId}`;
      await d.notifyUser?.(l.userId, { template, params: [l.ref, ...(why ? [why.slice(0, 300)] : [])], dedupeKey: `review:${l.review}` });
    } catch (err) { req.log.error({ err }, "WhatsApp notice failed"); }
  }
  /** CAC-006: a WhatsApp notice to the account's owner. The decision stands even if this fails. */
  async function tell(req: FastifyRequest, userId: number, template: "account_approved" | "account_rejected", reason?: string) {
    try {
      const [u] = await sql`select u.full_name, (select max(id) from account_reviews where user_id = u.id) as review from users u where u.id = ${userId}`;
      await d.notifyUser?.(userId, { template, params: [u.fullName, ...(reason ? [reason.slice(0, 300)] : [])], dedupeKey: `account:${userId}:${u.review}` });
    } catch (err) { req.log.error({ err }, "WhatsApp notice failed"); }
  }

  // ADM-005 accounts waiting for approval (and the other lists)
  app.get("/admin/accounts", auth, async (req) => {
    const q = z.object({
      status: z.enum(["pending", "approved", "rejected", "all"]).default("pending"),
      q: z.string().trim().max(100).optional(),                                               // ADM-011
      page: z.coerce.number().int().min(1).max(1000).default(1),
    }).parse(req.query);
    const like = q.q ? `%${q.q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
    const where = sql`true ${q.status === "all" ? sql`` : sql`and u.approval_status = ${q.status}`}
      ${like ? sql`and (u.full_name ilike ${like} or u.email ilike ${like} or u.mobile ilike ${like})` : sql``}`;
    const [{ total }] = await sql`select count(*)::int as total from users u where ${where}`;
    const items = await sql`select ${ACCOUNT(sql)} from ${ACCOUNT_FROM(sql)} where ${where}
      order by ${q.status === "pending" ? sql`u.created_at asc` : sql`u.created_at desc`}, u.id
      limit ${PAGE} offset ${(q.page - 1) * PAGE}`;
    return { items, total, page: q.page, pageSize: PAGE };
  });

  // ADM-011 one user with their listings
  app.get("/admin/accounts/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [account] = await sql`select ${ACCOUNT(sql)} from ${ACCOUNT_FROM(sql)} where u.id = ${id}`;
    if (!account) return reply.code(404).send({ error: "Account not found" });
    const listings = await sql`select ${CARD(sql)} from ${CARD_FROM(sql)} where l.user_id = ${id} order by l.created_at desc, l.id desc`;
    return { account, listings };
  });

  // ADM-006
  app.post("/admin/accounts/:id/approve", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const done = await sql.begin(async (tx) => {
      const [u] = await tx`update users set approval_status = 'approved', approval_reason = null
        where id = ${id} and approval_status <> 'approved' returning id`;
      if (u) await tx`insert into account_reviews (user_id, action, admin_id) values (${id}, 'approved', ${req.admin!.id})`;
      return u ? "ok" : (await tx`select 1 from users where id = ${id}`).length ? "already" : "missing";
    });
    if (done === "missing") return reply.code(404).send({ error: "Account not found" });
    if (done === "already") return reply.code(409).send({ error: "This account is already approved" });
    await tell(req, id, "account_approved");
    return { approvalStatus: "approved" };
  });
  app.post("/admin/accounts/:id/reject", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const { reason } = z.object({ reason: z.string().trim().max(1000).default("") }).parse(req.body ?? {});
    if (!reason) return reply.code(400).send({ errors: [{ field: "reason", message: "Write the reason the user will see" }] });
    const done = await sql.begin(async (tx) => {
      const [u] = await tx`update users set approval_status = 'rejected', approval_reason = ${reason}
        where id = ${id} and approval_status = 'pending' returning id`;
      if (u) await tx`insert into account_reviews (user_id, action, admin_id, reason) values (${id}, 'rejected', ${req.admin!.id}, ${reason})`;
      return u ? "ok" : (await tx`select 1 from users where id = ${id}`).length ? "not_pending" : "missing";
    });
    if (done === "missing") return reply.code(404).send({ error: "Account not found" });
    if (done === "not_pending") return reply.code(409).send({ error: "This account is not waiting for approval" });
    await tell(req, id, "account_rejected", reason);
    return { approvalStatus: "rejected" };
  });

  // ADM-002 media (BR-004: the admin may see everything of a listing)
  app.get("/admin/images/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [img] = await sql`select path, thumb_path from listing_images where id = ${id}`;
    const thumb = (req.query as { size?: string }).size === "thumb";
    return sendFile(reply, img && (await d.store.get(BUCKET_IMAGES, thumb ? img.thumbPath : img.path)), "image/webp", "Photo not found");
  });
  app.get("/admin/videos/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [v] = await sql`select path from listing_videos where id = ${id} and status = 'ready'`;
    return sendVideo(req, reply, v && (await d.store.get(BUCKET_IMAGES, v.path)));
  });
  app.get("/admin/videos/:id/poster", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [v] = await sql`select poster_path from listing_videos where id = ${id} and status = 'ready'`;
    return sendFile(reply, v && (await d.store.get(BUCKET_IMAGES, v.posterPath)), "image/webp", "Video not found");
  });
  app.get("/admin/documents/:id", auth, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const [doc] = await sql`select path, mime, original_name from listing_documents where id = ${id}`;
    const data = doc && (await d.store.get(BUCKET_DOCS, doc.path));
    if (!data) return reply.code(404).send({ error: "Document not found" });
    return reply.header("content-type", doc.mime).header("cache-control", "private, no-store").header("x-content-type-options", "nosniff")
      .header("content-disposition", `inline; filename="${doc.originalName}"`).send(data);
  });
}
