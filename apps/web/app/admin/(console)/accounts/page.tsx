"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, ChevronLeft, ChevronRight, Home, Mail, Phone, Search, UserRound, Users } from "lucide-react";
import { EmptyState, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api";
import type { Account } from "@/lib/admin";

interface Page { items: Account[]; total: number; page: number; pageSize: number }
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function AccountsPage() { return <Suspense><Accounts /></Suspense>; }

// ADM-011: every user, newest first, with search (no approval since CHG-014).
function Accounts() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const urlQ = sp.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const page = Number(sp.get("page") || 1);
  const [data, setData] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    api<Page>(`/admin/accounts?${new URLSearchParams({ page: String(page), ...(urlQ ? { q: urlQ } : {}) })}`).then(setData, () => setFailed(true));
  }, [page, urlQ]);
  useEffect(() => { setData(null); load(); }, [load]);
  const go = (p: Record<string, string>) => { const n = new URLSearchParams(sp); for (const [k, v] of Object.entries(p)) { if (v) n.set(k, v); else n.delete(k); } router.replace(`${path}?${n}`); };
  useEffect(() => {
    if (q === urlQ) return;
    const t = setTimeout(() => go({ q: q.trim(), page: "" }), 350);
    return () => clearTimeout(t);
  }, [q]);   // eslint-disable-line react-hooks/exhaustive-deps

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold">Accounts</h1>
          <p className="mt-1 text-muted">{data ? `${data.total} account${data.total === 1 ? "" : "s"}` : "Loading…"}</p>
        </div>
      </div>
      <div className="card p-3 sm:p-4"><div className="relative ">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or mobile" aria-label="Search accounts"
            className="h-11 w-full rounded-xl border border-line bg-canvas/50 pl-10 pr-3 text-[15px] placeholder:text-muted/70 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100" />
        </div></div>

      {failed ? <p className="card p-6 text-sm text-red-700">Could not load accounts. Refresh to try again.</p>
        : !data ? <div className="grid h-48 place-items-center"><Spinner /></div>
        : data.items.length === 0 ? <div className="card"><EmptyState icon={<Users className="size-7" />} title="Nothing here" body={urlQ ? "No account matches your search." : "No accounts yet."} /></div>
        : (
          <ul className="space-y-3">
            {data.items.map((a) => (
              <li key={a.id} className="card p-5">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2"><Link href={`/admin/accounts/${a.id}`} className="text-base font-semibold hover:text-brand-700 hover:underline">{a.fullName}</Link>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", a.role === "broker" ? "bg-sky-50 text-sky-800" : "bg-brand-50 text-brand-700")}>{a.role === "broker" ? "Broker" : "Seller"}</span></p>
                    <p className="flex items-center gap-1.5 text-muted"><Mail className="size-3.5" />{a.email ?? "No email (joined on WhatsApp)"}<span className="mx-1">·</span><Phone className="size-3.5" />{a.mobile}</p>
                    {a.role === "broker" && (
                      <p className="flex items-start gap-1.5 text-muted"><Building2 className="mt-0.5 size-3.5 shrink-0" />
                        <span>{[a.agencyName, a.businessAddress, a.cityName].filter(Boolean).join(", ")} · {a.businessPhone}{a.businessEmail ? ` · ${a.businessEmail}` : ""}{a.reraAgentNumber ? ` · RERA ${a.reraAgentNumber}` : " · no RERA number"}</span></p>
                    )}
                    <p className="flex items-center gap-1.5 text-xs text-muted"><UserRound className="size-3.5" />Registered {when(a.createdAt)}<span className="mx-1">·</span>
                      <Home className="size-3.5" /><Link href={`/admin/accounts/${a.id}`} className="hover:underline">{a.listingCount} listing{a.listingCount === 1 ? "" : "s"}</Link></p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

      {data && pages > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button disabled={page <= 1} onClick={() => go({ page: String(page - 1) })} className="grid size-9 place-items-center rounded-lg ring-1 ring-line disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="size-4" /></button>
          <span>Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => go({ page: String(page + 1) })} className="grid size-9 place-items-center rounded-lg ring-1 ring-line disabled:opacity-40" aria-label="Next page"><ChevronRight className="size-4" /></button>
        </div>
      )}

    </div>
  );
}
