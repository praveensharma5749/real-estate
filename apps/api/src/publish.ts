import type { FieldError, ListingInput } from "@re/shared";
import type { Sql } from "./db.js";
import { codeOf, idOf, type Meta } from "./meta.js";
import { checkPublish, load } from "./listings.js";
import { RESUBMITTED, findDuplicates, mediaState, ownerComparisons, submitForReview, type Match } from "./review.js";

/** Publishing and status changes, shared by the web API and the chat (CHG-012). */
export type PublishResult =
  | { kind: "changed"; status: string }
  | { kind: "in_review"; reasons: string[] }
  | { kind: "needs_review"; status: string | null; reasons: string[]; ownDuplicate: boolean; duplicates: Awaited<ReturnType<typeof ownerComparisons>> }
  | { kind: "errors"; errors: FieldError[] }
  | { kind: "checking" }
  | { kind: "refused"; error: string };
/** LST-024: what the user sees about possible duplicates. */
export async function duplicateView(sql: Sql, meta: Meta, input: ListingInput, matches: Match[]) {
  return { ownDuplicate: matches.some((x) => x.own), duplicates: await ownerComparisons(sql, meta, input, matches) };
}
interface Owner { id: number; role: "seller" | "broker" }

/** Runs in its own transaction, or in the caller's when there is one. */
const inTx = <R>(sql: Sql, fn: (tx: Sql) => Promise<R>) => ("begin" in sql ? (sql.begin((tx) => fn(tx as unknown as Sql)) as Promise<R>) : fn(sql));

/**
 * LST-013: complete → Active at once, unless a photo or the video is flagged (LST-020), another listing has the same
 * address (LST-021, LST-022) or the admin asked for changes (MNG-006). Then the user first sees the reasons, and on confirm the
 * listing goes to In review.
 */
export async function publishListing(sql: Sql, meta: Meta, id: number, user: Owner, confirm: boolean): Promise<PublishResult> {
  const [cur] = await sql`select status_id from listings where id = ${id}`;
  const current = codeOf(meta.statuses, cur.statusId);
  if (current === "in_review") return { kind: "refused", error: "This listing is already waiting for review" };
  const data = await load(sql, meta, id);
  const errors = await checkPublish(sql, meta, id, data, user.role);
  const media = await mediaState(sql, id);
  if (media.videoFailed) errors.push({ field: "images", message: "The video could not be processed. Remove it or upload it again.", step: 6 } as any);
  if (errors.length) return { kind: "errors", errors };
  if (media.pending) return { kind: "checking" };
  const reasons = [...media.reasons];
  const dup = await findDuplicates(sql, id, user.id, data);   // LST-021 / LST-022
  reasons.push(...dup.reasons);
  if (current === "changes_needed") reasons.push(RESUBMITTED);
  if (!reasons.length) {
    await sql`update listings set status_id = ${idOf(meta.statuses, "active")}, published_at = coalesce(published_at, now()) where id = ${id}`;
    return { kind: "changed", status: "active" };
  }
  if (!confirm) return { kind: "needs_review", status: current, reasons, ...(await duplicateView(sql, meta, data, dup.matches)) };
  await inTx(sql, (tx) => submitForReview(tx, meta, id, "owner", reasons, dup.matches.map((x) => x.id)));
  return { kind: "in_review", reasons };
}

/** MNG-003 */
export async function changeStatus(sql: Sql, meta: Meta, id: number, user: Owner, status: "active" | "inactive" | "sold" | "rented", confirm: boolean): Promise<PublishResult> {
  const [l] = await sql`select status_id, purpose_id from listings where id = ${id}`;
  const current = codeOf(meta.statuses, l.statusId), purpose = codeOf(meta.purposes, l.purposeId);
  const refused = (error: string): PublishResult => ({ kind: "refused", error });
  if (current === "in_review") return refused("This listing is waiting for review");
  if (current === "changes_needed") return refused("Make the changes, then submit the listing again from Review & publish");
  if (status === "active") return publishListing(sql, meta, id, user, confirm);
  if (current === "draft") return refused("Publish the draft first");
  if (status === "sold" && purpose !== "sale") return refused("Only a listing for sale can be marked sold");
  if (status === "rented" && purpose === "sale") return refused("Only a listing for rent or lease can be marked rented");
  await sql`update listings set status_id = ${idOf(meta.statuses, status)} where id = ${id}`;
  return { kind: "changed", status };
}
