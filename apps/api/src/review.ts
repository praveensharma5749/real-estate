import { formatINR, type ListingInput } from "@re/shared";
import type { Sql } from "./db.js";
import { codeOf, idOf, type Meta } from "./meta.js";
import { load } from "./listings.js";

type Tx = Sql;
export const RESUBMITTED = "Submitted again after changes";
export const COULD_NOT_RUN = "AI check could not run";
export const REJECT_REASONS = ["Images are not correct", "Images or video look AI-generated", "Duplicate listing", "Details look wrong"] as const;

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** LST-020: are checks still running, and the reason for every flagged photo or video. */
export async function mediaState(sql: Sql, id: number) {
  // A18: a file the admin already approved (added before the last approval) does not send the listing back again
  const approved = sql`(select max(created_at) from listing_reviews where listing_id = ${id} and action = 'approved')`;
  const imgs = await sql`select ai_status, ai_reason, created_at <= coalesce(${approved}, '-infinity') as approved
    from listing_images where listing_id = ${id} order by sort_order, id`;
  const [video] = await sql`select status, ai_status, ai_reason, created_at <= coalesce(${approved}, '-infinity') as approved
    from listing_videos where listing_id = ${id}`;
  const reasons: string[] = [];
  imgs.forEach((i, n) => { if (!i.approved && (i.aiStatus === "flagged" || i.aiStatus === "error")) reasons.push(`Photo ${n + 1}: ${lowerFirst(i.aiReason ?? COULD_NOT_RUN)}`); });
  if (video?.status === "ready" && !video.approved && (video.aiStatus === "flagged" || video.aiStatus === "error")) reasons.push(`Video: ${lowerFirst(video.aiReason ?? COULD_NOT_RUN)}`);
  const pending = imgs.some((i) => i.aiStatus === "pending") || (!!video && (video.status === "processing" || (video.status === "ready" && video.aiStatus === "pending")));
  return { pending, reasons, videoFailed: video?.status === "failed" };
}

/** The reason line for one photo (by its position) or the video, used when a live listing is sent back to review. */
export async function itemReason(sql: Sql, kind: "image" | "video", itemId: number) {
  if (kind === "video") {
    const [v] = await sql`select listing_id, ai_reason from listing_videos where id = ${itemId}`;
    return v ? { listingId: v.listingId as number, reason: `Video: ${lowerFirst(v.aiReason ?? COULD_NOT_RUN)}` } : null;
  }
  const [r] = await sql`select listing_id, ai_reason, pos from (select id, listing_id, ai_reason,
      row_number() over (partition by listing_id order by sort_order, id) as pos from listing_images
      where listing_id = (select listing_id from listing_images where id = ${itemId})) x where id = ${itemId}`;
  return r ? { listingId: r.listingId as number, reason: `Photo ${r.pos}: ${lowerFirst(r.aiReason ?? COULD_NOT_RUN)}` } : null;
}

export const normAddress = (s: string | undefined | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** A14: the details compared, with how each is shown. */
function compared(meta: Meta, i: ListingInput) {
  const name = (list: { id: number; name: string }[], v?: number) => (v === undefined ? undefined : list.find((x) => x.id === v)?.name);
  const unit = meta.areaUnits.find((u) => u.id === i.details.areaUnitId);
  const area = (v?: number) => (v === undefined ? undefined : `${v} ${unit?.shortName ?? "sq ft"}`);
  const sqft = (v?: number) => (v === undefined ? undefined : Math.round(v * (unit?.sqFtFactor ?? 1)));
  const num = (v?: number) => (v === undefined ? undefined : String(v));
  const d = i.details, p = i.pricing, l = i.location;
  // [label, value compared, value shown]
  return [
    ["Purpose", i.basic.purposeId, name(meta.purposes, i.basic.purposeId)],
    ["Property type", i.basic.typeId, name(meta.types, i.basic.typeId)],
    ["Price", p.salePrice, p.salePrice === undefined ? undefined : formatINR(p.salePrice)],
    ["Monthly rent", p.monthlyRent, p.monthlyRent === undefined ? undefined : formatINR(p.monthlyRent)],
    ["Security deposit", p.securityDeposit, p.securityDeposit === undefined ? undefined : formatINR(p.securityDeposit)],
    ["Built-up area", sqft(d.builtUpArea), area(d.builtUpArea)],
    ["Carpet area", sqft(d.carpetArea), area(d.carpetArea)],
    ["Super built-up area", sqft(d.superBuiltUpArea), area(d.superBuiltUpArea)],
    ["Plot area", sqft(d.plotArea), area(d.plotArea)],
    ["Bedrooms", d.bedrooms, num(d.bedrooms)],
    ["Bathrooms", d.bathrooms, num(d.bathrooms)],
    ["Balconies", d.balconies, num(d.balconies)],
    ["Floor number", d.floorNo, num(d.floorNo)],
    ["Total floors", d.totalFloors, num(d.totalFloors)],
    ["Furnishing", d.furnishingId, name(meta.furnishing, d.furnishingId)],
    ["Facing", d.facingId, name(meta.facings, d.facingId)],
    ["Construction status", d.constructionStatusId, name(meta.constructionStatuses, d.constructionStatusId)],
    ["Sub-locality", l.subLocality?.trim().toLowerCase(), l.subLocality],
    ["PIN code", l.pin, l.pin],
    ["Title", i.basic.title?.trim().toLowerCase(), i.basic.title],
  ] as [string, unknown, string | undefined][];
}

export const DUP = "Possibly duplicate";
/** LST-022 (A26): the user's own listings at the same address that block publishing. */
const OWN_BLOCKING = ["active", "inactive", "in_review", "changes_needed"];

export interface Match {
  id: number; ref: string; title: string | null; userId: number; status: string; ownerName: string; ownerRole: string;
  own: boolean;
}

/**
 * LST-021 / LST-022: listings at the same address this one may duplicate, newest first, with the reasons shown to the user:
 * other users' non-draft listings, or the user's own live ones (A26). Pairs the admin cleared (ADM-007) are left out.
 * Photos are not compared here (CHG-008): a user's repeated photo is refused at upload (LST-016), other users' never count.
 */
export async function findDuplicates(sql: Sql, id: number, userId: number, input: ListingInput) {
  const norm = normAddress(input.location.address);
  if (!input.location.localityId || !norm) return { matches: [] as Match[], reasons: [] as string[] };
  const cleared = sql`select other_id from duplicate_clears where listing_id = ${id} union select listing_id from duplicate_clears where other_id = ${id}`;
  const rows = await sql`select l.id, l.ref, l.title, l.user_id, s.code as status, u.full_name as owner_name, r.code as owner_role
    from listings l join listing_locations lo on lo.listing_id = l.id join listing_statuses s on s.id = l.status_id
      join users u on u.id = l.user_id join roles r on r.id = u.role_id
    where lo.locality_id = ${input.location.localityId} and l.id <> ${id} and s.code <> 'draft'
      and (l.user_id <> ${userId} or s.code in ${sql(OWN_BLOCKING)})
      and regexp_replace(lower(lo.address), '[^a-z0-9]', '', 'g') = ${norm}
      and l.id not in (${cleared})
    order by l.id desc`;
  const matches: Match[] = rows.map((r) => ({ id: r.id, ref: r.ref, title: r.title, userId: r.userId, status: r.status,
    ownerName: r.ownerName, ownerRole: r.ownerRole, own: r.userId === userId }));
  const reasons = matches.filter((x) => x.own).map((x) => `${DUP}: same address as your listing ${x.ref}`);
  if (matches.some((x) => !x.own)) reasons.push(`${DUP}: another listing has this address`);
  return { matches, reasons };
}

/** LST-024: one row per compared detail (address, locality, A14); rows empty on both sides are left out. */
async function compareRows(sql: Sql, meta: Meta, a: ListingInput, b: ListingInput) {
  const locIds = [a.location.localityId, b.location.localityId].filter((x): x is number => !!x);
  const locs = locIds.length ? await sql`select id, name from localities where id in ${sql(locIds)}` : [];
  const loc = (v?: number) => locs.find((l) => l.id === v)?.name as string | undefined;
  const head: [string, unknown, string | undefined][][] = [a, b].map((i) => [
    ["Address", normAddress(i.location.address) || undefined, i.location.address || undefined],
    ["Locality", i.location.localityId, loc(i.location.localityId)],
  ]);
  const x = [...head[0], ...compared(meta, a)], y = [...head[1], ...compared(meta, b)];
  return x.flatMap(([label, va, sa], k) => (sa === undefined && y[k][2] === undefined ? []
    : [{ label, this: sa ?? "—", other: y[k][2] ?? "—", same: va === y[k][1] }]));
}

const LIMIT = 5;   // A29

/** LST-024: what the owner may see (D7): their own listings in full; other users' only Same / Different. */
export async function ownerComparisons(sql: Sql, meta: Meta, input: ListingInput, matches: Match[]) {
  return Promise.all(matches.slice(0, LIMIT).map(async (x) => {
    const rows = await compareRows(sql, meta, input, await load(sql, meta, x.id));
    return x.own
      ? { own: true, id: x.id, ref: x.ref, title: x.title, rows }
      : { own: false, rows: rows.map((r) => ({ label: r.label, same: r.same })) };
  }));
}

/** ADM-007: the admin sees everything of both listings, for every match (all of them are cleared by "Not a duplicate"). */
export async function adminComparisons(sql: Sql, meta: Meta, input: ListingInput, matches: Match[]) {
  return Promise.all(matches.map(async (x) => ({
    id: x.id, ref: x.ref, title: x.title, status: x.status, owner: { fullName: x.ownerName, role: x.ownerRole }, sameOwner: x.own,
    rows: await compareRows(sql, meta, input, await load(sql, meta, x.id)),
  })));
}

/** LST-013 / MNG-006: the listing waits for the admin, with its reasons (ADM-004 history row). */
export async function submitForReview(tx: Tx, meta: Meta, id: number, actor: "owner" | "system", reasons: string[], duplicateIds: number[] = []) {
  await tx`update listings set status_id = ${idOf(meta.statuses, "in_review")}, possible_duplicate = ${duplicateIds.length > 0} where id = ${id}`;
  await tx`insert into listing_reviews (listing_id, action, actor, reasons, duplicate_ids)
    values (${id}, 'submitted', ${actor}, ${reasons}, ${duplicateIds})`;
}

/** LST-020: a photo or the video of a live listing was flagged → back to review. */
export async function sendBackIfLive(sql: Sql, meta: Meta, listingId: number, reason: string) {
  await sql.begin(async (tx) => {
    const [l] = await tx`select status_id from listings where id = ${listingId} for update`;
    if (!l || codeOf(meta.statuses, l.statusId) !== "active") return;
    await submitForReview(tx as unknown as Sql, meta, listingId, "system", [reason]);
  });
}

/** MNG-006: the reasons the owner sees for In review (latest submission) or Changes needed (latest rejection). */
export async function ownerReview(sql: Sql, id: number, status: string | null) {
  const action = status === "in_review" ? "submitted" : status === "changes_needed" ? "rejected" : null;
  if (!action) return null;
  const [r] = await sql`select reasons, note, created_at from listing_reviews where listing_id = ${id} and action = ${action} order by id desc limit 1`;
  return r ? { reasons: r.reasons as string[], note: (r.note as string | null) ?? null, at: r.createdAt } : null;
}
