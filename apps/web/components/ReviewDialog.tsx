"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock, Copy, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { Button, Checkbox, Dialog, Spinner, cn } from "./ui";
import { CompareTable, DuplicateTag } from "./Compare";
import { api } from "@/lib/api";
import type { AiStatus, Comparison, NeedsReview, Review, Status } from "@/lib/types";

/**
 * LST-013 / LST-021 to LST-024: before a listing goes to In review the user sees why, and can compare it with possible
 * duplicates. When it is at the same address as one of their own listings (LST-022) they must tick that they checked.
 */
export function useReviewConfirm() {
  const [state, setState] = useState<{ nr: NeedsReview; resolve: (v: boolean) => void } | null>(null);
  const [checked, setChecked] = useState(false);
  const ask = useCallback((nr: NeedsReview) => new Promise<boolean>((resolve) => { setChecked(false); setState({ nr, resolve }); }), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const own = !!state?.nr.ownDuplicate;
  const node = (
    <Dialog open={!!state} onClose={() => close(false)} size="lg"
      title={own ? "You already have a listing at this address" : "This listing needs a review before it goes live"}
      footer={<>
        <Button variant="secondary" onClick={() => close(false)}>Cancel</Button>
        <Button onClick={() => close(true)} disabled={own && !checked}><ShieldCheck className="size-4" />Submit for review</Button>
      </>}>
      {state && <NeedsReviewBody nr={state.nr} />}
      {own && <div className="mt-4 rounded-2xl border border-line bg-canvas/60 p-4">
        <Checkbox label="I have checked. Submit it as a possible duplicate" checked={checked} onChange={setChecked}
          description="It will not be published. Our team will compare both listings and decide." />
      </div>}
    </Dialog>
  );
  return [ask, node] as const;
}

function NeedsReviewBody({ nr }: { nr: NeedsReview }) {
  return (
    <div className="space-y-4">
      <p>{nr.ownDuplicate ? <>It cannot be published as it is. </> : null}Our team will check it and it stays <b>In review</b> until approved. You can still edit it, or cancel and change it first.</p>
      <ul className="space-y-1.5 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-orange-950">
        {nr.reasons.map((r) => <li key={r} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{r}</li>)}
      </ul>
      <DuplicateList items={nr.duplicates} />
    </div>
  );
}

/** LST-024: one comparison per matching listing. */
export function DuplicateList({ items }: { items: Comparison[] }) {
  return <>{items.map((s, i) => (
    <section key={i} className="space-y-3 rounded-2xl border border-line p-4">
      <p className="flex flex-wrap items-center gap-2 font-semibold text-ink"><Copy className="size-4 text-sky-700" />
        {s.own ? <>Your listing <span className="font-mono">{s.ref}</span> has the same address</> : "A listing by another user has the same address"}</p>
      <CompareTable rows={s.rows} otherLabel={s.own ? s.ref : "Other listing"} />
    </section>
  ))}</>;
}

/** LST-024 later: the owner of a tagged listing opens the comparison. Only the admin can clear the tag. */
export function DuplicateCompare({ listingId, className }: { listingId: number; className?: string }) {
  const [items, setItems] = useState<Comparison[] | null | "error">(null);
  const [open, setOpen] = useState(false);
  function show() {
    setOpen(true); setItems(null);
    api<{ duplicates: Comparison[] }>(`/listings/${listingId}/duplicates`).then((r) => setItems(r.duplicates), () => setItems("error"));
  }
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <DuplicateTag />
      <Button size="sm" variant="secondary" onClick={show}><Copy className="size-3.5" />Compare</Button>
      <Dialog open={open} onClose={() => setOpen(false)} size="lg" title="Possibly duplicate" footer={<Button variant="secondary" onClick={() => setOpen(false)}>Close</Button>}>
        <p className="mb-4 text-sm text-muted">Our team will compare these listings. Only they can mark it as not a duplicate.</p>
        {items === null ? <div className="grid h-32 place-items-center"><Spinner /></div>
          : items === "error" ? <p className="text-sm text-red-700">Could not load the comparison. Try again.</p>
          : items.length === 0 ? <p className="text-sm text-muted">No matching listing found any more.</p>
          : <div className="space-y-4"><DuplicateList items={items} /></div>}
      </Dialog>
    </div>
  );
}

/**
 * Publish or activate. When the API answers needsReview, the user confirms first and it is sent again with confirm.
 * Returns the new status, or null when the user cancelled.
 */
export async function submitWithReview(send: (confirm: boolean) => Promise<{ status: Status; needsReview?: NeedsReview }>, ask: (nr: NeedsReview) => Promise<boolean>) {
  const r = await send(false);
  if (!r.needsReview) return r.status;
  if (!(await ask(r.needsReview))) return null;
  return (await send(true)).status;
}

/** MNG-006: why a listing is In review, or what the admin asked to change. */
export function ReviewNotice({ status, review, editHref, className }: { status: Status; review: Review | null; editHref?: string; className?: string }) {
  if (status !== "in_review" && status !== "changes_needed") return null;
  const waiting = status === "in_review";
  return (
    <div className={cn("rounded-2xl border p-4 text-sm", waiting ? "border-orange-200 bg-orange-50 text-orange-950" : "border-red-200 bg-red-50 text-red-900", className)} role="status">
      <p className="flex items-center gap-2 font-semibold">{waiting ? <Clock className="size-4" /> : <AlertTriangle className="size-4" />}
        {waiting ? "In review — not live until our team approves it" : "Changes needed — our team did not approve this listing"}</p>
      {!!review?.reasons.length && <ul className="mt-2 list-inside list-disc space-y-0.5">{review.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
      {review?.note && <p className="mt-2"><span className="font-semibold">Note from the reviewer:</span> {review.note}</p>}
      {!waiting && editHref && <Link href={editHref} className="mt-3 inline-flex items-center gap-1 font-semibold underline">Make the changes, then Submit again from Review &amp; publish<ArrowRight className="size-3.5" /></Link>}
    </div>
  );
}

/** Short reasons line for cards and rows. */
export function ReasonsLine({ status, reasons, className }: { status: Status; reasons: string[] | null; className?: string }) {
  if ((status !== "in_review" && status !== "changes_needed") || !reasons?.length) return null;
  return <p className={cn("line-clamp-2 text-xs", status === "in_review" ? "text-orange-800" : "text-red-700", className)}>{reasons.join(" · ")}</p>;
}

/** LST-020: the AI check result of one photo or the video. Nothing is shown when it is clear. */
export function AiFlag({ status, reason, className }: { status: AiStatus; reason: string | null; className?: string }) {
  if (status === "clear") return null;
  if (status === "pending") return <p className={cn("flex items-center gap-1.5 text-xs text-muted", className)}><Loader2 className="size-3 animate-spin" />Checking…</p>;
  const title = status === "error" ? "AI check could not run" : "Possibly AI-generated";
  const why = status === "flagged" ? reason?.replace(/^Possibly AI-generated:\s*/, "") : "Our team will look at it.";
  return (
    <div className={cn("text-xs text-orange-900", className)}>
      <p className="flex items-center gap-1.5 font-semibold"><Sparkles className="size-3.5" />{title}</p>
      {why && <p className="mt-0.5 line-clamp-3 text-orange-900/80" title={why}>{why}</p>}
    </div>
  );
}
