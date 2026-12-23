"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, ChevronLeft, ChevronRight, LayoutGrid, List, Plus, Search, SearchX, X } from "lucide-react";
import { ActionMenu, PURPOSE_LABEL, PropertyCard, Thumb, priceText, useListingActions } from "@/components/PropertyCard";
import { ButtonLink, EmptyState, Segmented, Select, StatusBadge, cn, useConfirm, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { useCanEdit } from "@/lib/session";
import { useDebounced, useMeta } from "@/lib/hooks";
import { ReasonsLine, useReviewConfirm } from "@/components/ReviewDialog";
import { DuplicateTag } from "@/components/Compare";
import type { Card } from "@/lib/types";

interface Page { items: Card[]; total: number; page: number; pageSize: number }

export default function PropertiesPage() { return <Suspense><Properties /></Suspense>; }

function Properties() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const meta = useMeta();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const dq = useDebounced(q.trim(), 350);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [data, setData] = useState<Page | null>(null);
  const [confirm, confirmNode] = useConfirm();
  const [ask, askNode] = useReviewConfirm();

  const get = (k: string) => sp.get(k) ?? "";
  const setParam = useCallback((patch: Record<string, string>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) v ? p.set(k, v) : p.delete(k);
    if (!("page" in patch)) p.delete("page");
    router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
  }, [sp, router, path]);

  useEffect(() => { if (dq !== get("q")) setParam({ q: dq }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const v = localStorage.getItem("propView"); if (v === "list" || v === "grid") setView(v); }, []);

  const qs = sp.toString();
  const toast = useToast();
  const load = useCallback(() => {
    api<Page>(`/listings${qs ? `?${qs}` : ""}`).then(setData, (e) => { setData({ items: [], total: 0, page: 1, pageSize: 12 }); toast(e instanceof Error ? e.message : "Could not load listings", "error"); });
  }, [qs, toast]);
  useEffect(() => { setData(null); load(); }, [load]);
  const actionsFor = useListingActions(load, confirm, ask);
  const canEdit = useCanEdit();

  const filtersOn = ["status", "purpose", "type"].some((k) => sp.get(k)) || !!sp.get("q");
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const page = Number(get("page") || 1);

  return (
    <div className="animate-fade-up space-y-6">
      {confirmNode}{askNode}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold">My properties</h1>
          <p className="mt-1 text-muted">{data ? `${data.total} listing${data.total === 1 ? "" : "s"}${filtersOn ? " match your filters" : ""}` : "Loading…"}</p>
        </div>
        <ButtonLink href="/properties/new" disabled={!canEdit}><Plus className="size-4" />Add property</ButtonLink>
      </div>

      <div className="card space-y-3 p-3 sm:p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, reference (PR-…) or locality"
              className="h-11 w-full rounded-xl border border-line bg-canvas/50 pl-10 pr-10 text-[15px] placeholder:text-muted/70 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100" aria-label="Search listings" />
            {q && <button onClick={() => setQ("")} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-ink/5" aria-label="Clear search"><X className="size-4" /></button>}
          </div>
          <Segmented size="sm" value={get("purpose")} onChange={(v) => setParam({ purpose: v })} className="self-start md:self-auto"
            options={[{ value: "", label: "All" }, { value: "sale", label: "Sale" }, { value: "rent", label: "Rent" }, { value: "lease", label: "Lease" }]} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
          <Select aria-label="Property type" value={get("type")} onChange={(e) => setParam({ type: e.target.value })} placeholder="All property types"
            options={(meta?.types ?? []).map((t) => ({ value: t.id, label: t.name }))} />
          <Select aria-label="Status" value={get("status")} onChange={(e) => setParam({ status: e.target.value })} placeholder="All statuses"
            options={[["active", "Active"], ["draft", "Draft"], ["inactive", "Inactive"], ["sold", "Sold"], ["rented", "Rented"], ["in_review", "In review"], ["changes_needed", "Changes needed"]].map(([value, label]) => ({ value, label }))} />
          <Select aria-label="Sort" value={get("sort") || "updated"} onChange={(e) => setParam({ sort: e.target.value === "updated" ? "" : e.target.value })}
            options={[["updated", "Recently updated"], ["newest", "Newest first"], ["oldest", "Oldest first"], ["price_high", "Price: high to low"], ["price_low", "Price: low to high"]].map(([value, label]) => ({ value, label }))} />
          <div className="flex items-center justify-end gap-2">
            {filtersOn && <button onClick={() => { setQ(""); router.replace(path); }} className="h-11 rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50">Clear</button>}
            <div className="inline-flex rounded-xl border border-line bg-white p-1">
              {([["grid", LayoutGrid], ["list", List]] as const).map(([v, Icon]) => (
                <button key={v} onClick={() => { setView(v); localStorage.setItem("propView", v); }} aria-label={`${v} view`} aria-pressed={view === v}
                  className={cn("grid size-9 place-items-center rounded-lg transition", view === v ? "bg-brand-700 text-white" : "text-muted hover:bg-brand-50")}><Icon className="size-4" /></button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {!data ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="card overflow-hidden"><div className="skeleton aspect-[4/3] rounded-none" /><div className="space-y-2 p-4"><div className="skeleton h-5 w-1/3" /><div className="skeleton h-4 w-2/3" /></div></div>)}</div>
      ) : data.items.length === 0 ? (
        <div className="card">
          {filtersOn
            ? <EmptyState icon={<SearchX className="size-7" />} title="No listings match" body="Try another search or clear the filters." action={<button onClick={() => { setQ(""); router.replace(path); }} className="font-semibold text-brand-700 hover:underline">Clear filters</button>} />
            : <EmptyState icon={<Building2 className="size-7" />} title="No properties yet" body="Your listings will appear here. Start with the basics and save a draft anytime." action={<ButtonLink href="/properties/new" disabled={!canEdit}><Plus className="size-4" />Add property</ButtonLink>} />}
        </div>
      ) : view === "grid" ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((c) => <PropertyCard key={c.id} c={c} actions={actionsFor(c)} />)}</div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="hidden border-b border-line bg-canvas/60 text-xs uppercase tracking-wide text-muted md:table-header-group">
              <tr><th className="px-5 py-3 font-semibold">Property</th><th className="px-3 py-3 font-semibold">Type</th><th className="px-3 py-3 font-semibold">Price</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-3 py-3 font-semibold">Updated</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((c) => (
                <tr key={c.id} className="transition hover:bg-canvas/50">
                  <td className="px-4 py-3 md:px-5">
                    <Link href={`/properties/${c.id}`} className="flex items-center gap-3">
                      <Thumb id={c.coverImageId} className="size-14 shrink-0 rounded-xl" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{c.title || "Untitled draft"}</p>
                        <p className="truncate text-xs text-muted"><span className="font-mono">{c.ref}</span> · {[c.localityName, c.cityName].filter(Boolean).join(", ") || "No location"}</p>
                        <p className="mt-1 text-xs md:hidden"><StatusBadge status={c.status} /> <span className="ml-1 font-semibold text-brand-800">{priceText(c)}</span></p>
                        <ReasonsLine status={c.status} reasons={c.reviewReasons} className="mt-1 md:hidden" />
                      </div>
                    </Link>
                  </td>
                  <td className="hidden px-3 md:table-cell"><p>{c.typeName ?? "—"}</p><p className="text-xs text-muted">{c.purpose ? PURPOSE_LABEL[c.purpose] : ""}</p></td>
                  <td className="hidden px-3 font-semibold text-brand-800 md:table-cell">{priceText(c)}</td>
                  <td className="hidden max-w-56 px-3 md:table-cell"><StatusBadge status={c.status} /><ReasonsLine status={c.status} reasons={c.reviewReasons} className="mt-1" />{c.possibleDuplicate && <DuplicateTag className="mt-1" />}</td>
                  <td className="hidden px-3 text-muted md:table-cell">{new Date(c.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                  <td className="px-3 text-right"><ActionMenu actions={actionsFor(c)} className="inline-block" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && pages > 1 && (
        <nav className="flex items-center justify-center gap-2" aria-label="Pages">
          <button disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })} className="grid size-10 place-items-center rounded-xl border border-line bg-white disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="size-4" /></button>
          <span className="px-3 text-sm text-muted">Page <b className="text-ink">{page}</b> of {pages}</span>
          <button disabled={page >= pages} onClick={() => setParam({ page: String(page + 1) })} className="grid size-10 place-items-center rounded-xl border border-line bg-white disabled:opacity-40" aria-label="Next page"><ChevronRight className="size-4" /></button>
        </nav>
      )}
    </div>
  );
}
