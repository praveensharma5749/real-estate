"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, ChevronLeft, ChevronRight, ImageOff, Search, Sparkles } from "lucide-react";
import { EmptyState, STATUS_LABEL, Select, Spinner, StatusBadge } from "@/components/ui";
import { DuplicateTag } from "@/components/Compare";
import { priceText } from "@/components/PropertyCard";
import { adminUrl, api } from "@/lib/api";
import type { Card } from "@/lib/types";

type Row = Card & { ownerName: string; ownerRole: "seller" | "broker"; aiFlag: boolean };
interface Page { items: Row[]; total: number; page: number; pageSize: number; cities: { id: number; name: string }[] }

export default function AllListingsPage() { return <Suspense><AllListings /></Suspense>; }

// ADM-010: every listing of every user and status, read only; search and filters.
function AllListings() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [data, setData] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const page = Number(sp.get("page") || 1);
  const set = (p: Record<string, string>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(p)) { if (v) n.set(k, v); else n.delete(k); }
    if (!("page" in p)) n.delete("page");
    router.replace(`${path}?${n}`);
  };
  const key = sp.toString();
  useEffect(() => {
    setData(null); setFailed(false);
    api<Page>(`/admin/listings?${key}`).then(setData, () => setFailed(true));
  }, [key]);
  // search as you type, after a short pause
  useEffect(() => {
    if (q === (sp.get("q") ?? "")) return;
    const t = setTimeout(() => set({ q: q.trim() }), 350);
    return () => clearTimeout(t);
  }, [q]);   // eslint-disable-line react-hooks/exhaustive-deps
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Listings</h1>
        <p className="mt-1 text-muted">{data ? `${data.total} listing${data.total === 1 ? "" : "s"} from all users` : "Loading…"}</p>
      </div>

      <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reference, title or owner" aria-label="Search listings"
            className="h-11 w-full rounded-xl border border-line bg-canvas/50 pl-10 pr-3 text-[15px] placeholder:text-muted/70 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100" />
        </div>
        <div className="grid grid-cols-3 gap-3 lg:w-[34rem]">
          <Select aria-label="Status" className="h-11" value={sp.get("status") ?? ""} onChange={(e) => set({ status: e.target.value })} placeholder="All statuses"
            options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
          <Select aria-label="City" className="h-11" value={sp.get("cityId") ?? ""} onChange={(e) => set({ cityId: e.target.value })} placeholder="All cities"
            options={(data?.cities ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          <Select aria-label="Tag" className="h-11" value={sp.get("tag") ?? ""} onChange={(e) => set({ tag: e.target.value })} placeholder="All tags"
            options={[{ value: "duplicate", label: "Possibly duplicate" }, { value: "ai", label: "AI flag" }]} />
        </div>
      </div>

      <section className="card overflow-hidden">
        {failed ? <p className="p-6 text-sm text-red-700">Could not load listings. Refresh to try again.</p>
          : !data ? <div className="grid h-48 place-items-center"><Spinner /></div>
          : data.items.length === 0 ? <EmptyState icon={<Building2 className="size-7" />} title="No listings found" body="Try another search or filter." />
          : (
            <table className="w-full text-left text-sm">
              <thead className="hidden border-b border-line bg-canvas/60 text-xs uppercase tracking-wide text-muted md:table-header-group">
                <tr><th className="px-5 py-3 font-medium">Property</th><th className="px-3 py-3 font-medium">Owner</th><th className="px-3 py-3 font-medium">Price</th><th className="px-3 py-3 font-medium">Status</th><th className="px-5 py-3 text-right font-medium">Added</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((x) => (
                  <tr key={x.id} className="cursor-pointer transition hover:bg-canvas/60" onClick={() => router.push(`/admin/listings/${x.id}`)}>
                    <td className="px-5 py-3">
                      <Link href={`/admin/listings/${x.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        {x.coverImageId ? <img src={adminUrl.image(x.coverImageId, true)} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                          : <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-canvas text-muted"><ImageOff className="size-5" /></span>}
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{x.title || "Untitled"}</span>
                          <span className="block truncate text-xs text-muted"><span className="font-mono">{x.ref}</span> · {[x.localityName, x.cityName].filter(Boolean).join(", ") || "No location"}</span>
                          <span className="mt-1 flex flex-wrap gap-1.5 md:hidden"><StatusBadge status={x.status} /></span>
                        </span>
                      </Link>
                    </td>
                    <td className="hidden px-3 md:table-cell"><p className="font-medium">{x.ownerName}</p><p className="text-xs text-muted">{x.ownerRole === "broker" ? "Broker" : "Seller"}</p></td>
                    <td className="hidden px-3 font-display font-bold text-brand-800 md:table-cell">{priceText(x)}</td>
                    <td className="hidden px-3 md:table-cell">
                      <div className="flex flex-col items-start gap-1"><StatusBadge status={x.status} />{x.possibleDuplicate && <DuplicateTag />}
                        {x.aiFlag && <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-800"><Sparkles className="size-3" />AI flag</span>}</div>
                    </td>
                    <td className="hidden px-5 text-right text-xs text-muted md:table-cell">{new Date(x.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
