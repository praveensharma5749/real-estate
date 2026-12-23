"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { Button, Dialog, cn } from "./ui";
import type { AiStatus, NeedsReview, Review, Status } from "@/lib/types";

/** LST-013 / LST-021: before a listing goes to In review the user sees why, and what differs from listings at the same address. */
export function useReviewConfirm() {
  const [state, setState] = useState<{ nr: NeedsReview; resolve: (v: boolean) => void } | null>(null);
  const ask = useCallback((nr: NeedsReview) => new Promise<boolean>((resolve) => setState({ nr, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const node = (
    <Dialog open={!!state} onClose={() => close(false)} size="lg" title="This listing needs a review before it goes live"
      footer={<>
        <Button variant="secondary" onClick={() => close(false)}>Cancel</Button>
        <Button onClick={() => close(true)}><ShieldCheck className="size-4" />Submit for review</Button>
      </>}>
      {state && <NeedsReviewBody nr={state.nr} />}
    </Dialog>
  );
  return [ask, node] as const;
}

function NeedsReviewBody({ nr }: { nr: NeedsReview }) {
  return (
    <div className="space-y-4">
      <p>Our team will check it and it stays <b>In review</b> until approved. You can still edit it, or cancel and change it first.</p>
      <ul className="space-y-1.5 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-orange-950">
        {nr.reasons.map((r) => <li key={r} className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{r}</li>)}
      </ul>
      {nr.sameAddress.map((s, i) => (
        <div key={i} className="rounded-2xl border border-line p-4">
          <p className="font-semibold text-ink">{s.own ? <>Your listing <span className="font-mono">{s.ref}</span> has this address</> : "A listing by another user has this address"}</p>
          {s.differences.length === 0 ? <p className="mt-1 text-muted">No differences found.</p>
            : s.own ? (
              <table className="mt-2 w-full text-left text-[13px]">
                <thead className="text-muted"><tr><th className="py-1 font-medium">Detail</th><th className="py-1 font-medium">{s.ref}</th><th className="py-1 font-medium">This listing</th></tr></thead>
                <tbody className="divide-y divide-line">{s.differences.map((x) => <tr key={x.label}><td className="py-1.5 pr-2">{x.label}</td><td className="py-1.5 pr-2">{x.old}</td><td className="py-1.5 font-semibold text-ink">{x.new}</td></tr>)}</tbody>
              </table>
            ) : <p className="mt-1">Different details: <span className="font-medium text-ink">{s.differences.map((x) => x.label).join(", ")}</span></p>}
        </div>
      ))}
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
