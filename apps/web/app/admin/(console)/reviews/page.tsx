"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { EmptyState, Segmented, Select, Spinner, StatusBadge, cn } from "@/components/ui";
import { api } from "@/lib/api";
import type { Status } from "@/lib/types";

interface Item { id: number; ref: string; title: string | null; status: Status; ownerName: string; ownerRole: "seller" | "broker"; localityName: string | null; cityName: string | null; reasons: string[]; note: string | null; at: string; kinds: string[] }
interface Page { items: Item[]; total: number; page: number; pageSize: number }

const KIND_LABEL: Record<string, string> = { ai: "AI flag", duplicate: "Possibly duplicate", check_failed: "Check could not run", resubmitted: "Submitted again" };
const TABS = [{ value: "in_review", label: "In review" }, { value: "changes_needed", label: "Changes needed" }, { value: "approved", label: "Recently approved" }];

export default function QueuePage() { return <Suspense><Queue /></Suspense>; }

// ADM-002: listings waiting for the admin, newest first (CHG-015); other statuses read only. Moved to /admin/reviews by CHG-007 (ADM-008).
function Queue() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const status = sp.get("status") || "in_review";
  const reason = sp.get("reason") || "";
  const page = Number(sp.get("page") || 1);
  const [data, setData] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const set = (p: Record<string, string>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(p)) { if (v) n.set(k, v); else n.delete(k); }
    if (!("page" in p)) n.delete("page");
    router.replace(`${path}?${n}`);
  };
  useEffect(() => {
    setData(null); setFailed(false);
    const q = new URLSearchParams({ status, page: String(page), ...(reason && status === "in_review" ? { reason } : {}) });
    api<Page>(`/admin/reviews?${q}`).then(setData, () => setFailed(true));
  }, [status, reason, page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold">Review queue</h1>
          <p className="mt-1 text-muted">{data ? `${data.total} listing${data.total === 1 ? "" : "s"}` : "Loading…"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented size="sm" value={status} onChange={(v) => set({ status: v === "in_review" ? "" : v, reason: "" })} options={TABS} />
          {status === "in_review" && <Select aria-label="Reason" className="h-10 w-52" value={reason} onChange={(e) => set({ reason: e.target.value })} placeholder="All reasons"
            options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />}
        </div>
      </div>

      <section className="card overflow-hidden">
        {failed ? <p className="p-6 text-sm text-red-700">Could not load the queue. Refresh to try again.</p>
          : !data ? <div className="grid h-48 place-items-center"><Spinner /></div>
          : data.items.length === 0 ? <EmptyState icon={<Inbox className="size-7" />} title="Nothing here" body={status === "in_review" ? "No listings are waiting for review." : "No listings in this list."} />
          : (
            <ul className="divide-y divide-line">
              {data.items.map((x) => (
                <li key={x.id}>
                  <Link href={`/admin/listings/${x.id}`} className="flex flex-col gap-2 px-5 py-4 transition hover:bg-canvas/60 sm:flex-row sm:items-center sm:gap-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{x.title || "Untitled"}</p>
                      <p className="truncate text-sm text-muted"><span className="font-mono">{x.ref}</span> · {x.ownerRole === "broker" ? "Broker" : "Seller"} {x.ownerName} · {[x.localityName, x.cityName].filter(Boolean).join(", ") || "No location"}</p>
                      {x.kinds.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{x.kinds.map((k) => <span key={k} className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", k === "duplicate" ? "bg-sky-50 text-sky-800" : k === "resubmitted" ? "bg-ink/5 text-ink-soft" : "bg-orange-50 text-orange-800")}>{KIND_LABEL[k]}</span>)}</div>}
                      {status !== "in_review" && (x.reasons.length > 0 || x.note) && <p className="mt-1 line-clamp-1 text-xs text-muted">{[...x.reasons, x.note].filter(Boolean).join(" · ")}</p>}
                    </div>
                    <div className="flex items-center gap-3 text-sm text-muted sm:flex-col sm:items-end sm:gap-1">
                      <StatusBadge status={x.status} />
                      <span>{status === "in_review" ? "Submitted" : status === "approved" ? "Approved" : "Sent back"} {new Date(x.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>

      {data && pages > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button disabled={page <= 1} onClick={() => set({ page: String(page - 1) })} className="grid size-9 place-items-center rounded-lg ring-1 ring-line disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="size-4" /></button>
          <span>Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => set({ page: String(page + 1) })} className="grid size-9 place-items-center rounded-lg ring-1 ring-line disabled:opacity-40" aria-label="Next page"><ChevronRight className="size-4" /></button>
        </div>
      )}
    </div>
  );
}
