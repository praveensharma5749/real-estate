"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, CircleDot, Copy, Inbox, ShieldCheck, UserRound, Users } from "lucide-react";
import { EmptyState, cn } from "@/components/ui";
import { DuplicateTag } from "@/components/Compare";
import { api } from "@/lib/api";

interface Overview {
  counts: { inReview: number; possibleDuplicate: number; accountsPending: number; active: number; listings: number; users: number };
  reviews: { id: number; ref: string; title: string | null; possibleDuplicate: boolean; reasons: string[]; at: string; kinds: string[] }[];
  accounts: { id: number; fullName: string; role: "seller" | "broker"; createdAt: string }[];
}
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// ADM-009: counts and the oldest waiting items, in the seller dashboard's style (ADM-008).
export default function OverviewPage() {
  const [d, setD] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api<Overview>("/admin/overview").then(setD, () => setFailed(true)); }, []);

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const stats = [
    { k: "inReview", label: "In review", icon: Inbox, href: "/admin/reviews", main: true },
    { k: "possibleDuplicate", label: "Possibly duplicate", icon: Copy, href: "/admin/reviews?reason=duplicate", dot: "bg-sky-500" },
    { k: "accountsPending", label: "Accounts pending", icon: UserRound, href: "/admin/accounts", dot: "bg-orange-500" },
    { k: "active", label: "Active listings", icon: CircleDot, href: "/admin/listings?status=active", dot: "bg-emerald-500" },
    { k: "listings", label: "All listings", icon: Building2, href: "/admin/listings", dot: "bg-brand-500" },
    { k: "users", label: "All users", icon: Users, href: "/admin/accounts?status=all", dot: "bg-slate-400" },
  ] as const;

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <p className="text-sm font-medium text-muted">{greet}</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Welcome, admin</h1>
      </div>
      {failed && <p className="card p-6 text-sm text-red-700">Could not load the overview. Refresh to try again.</p>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {stats.map((s) => (
          <Link key={s.k} href={s.href} className={cn("relative overflow-hidden rounded-2xl p-5 shadow-soft ring-1 ring-line/70 transition hover:-translate-y-0.5",
            "main" in s ? "bg-linear-to-br from-brand-600 to-brand-800 text-white" : "bg-white")}>
            <div className="flex items-center justify-between">
              <span className={cn("text-sm font-medium", "main" in s ? "text-brand-100" : "text-muted")}>{s.label}</span>
              <s.icon className={cn("size-[18px]", "main" in s ? "text-sand-300" : "text-muted")} />
            </div>
            {d ? <p className="mt-3 font-display text-4xl font-bold">{d.counts[s.k]}</p> : <div className="skeleton mt-4 h-9 w-14" />}
            {"dot" in s && <span className={`absolute bottom-0 left-5 h-1 w-10 rounded-t-full ${s.dot}`} />}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card min-w-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold">Waiting for review</h2>
            <Link href="/admin/reviews" className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Review queue <ArrowRight className="size-3.5" /></Link>
          </div>
          {!d ? <Skeleton /> : d.reviews.length === 0 ? <EmptyState icon={<ShieldCheck className="size-7" />} title="All clear" body="No listings are waiting for review." /> : (
            <ul className="divide-y divide-line">
              {d.reviews.map((x) => (
                <li key={x.id}><Link href={`/admin/listings/${x.id}`} className="block px-5 py-3.5 transition hover:bg-canvas/60">
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate font-semibold">{x.title || "Untitled"}</p>
                    <span className="shrink-0 text-xs text-muted">{when(x.at)}</span>
                  </div>
                  <p className="font-mono text-[11px] text-muted">{x.ref}</p>
                  {x.possibleDuplicate && <DuplicateTag className="mt-1.5" />}
                  {x.reasons.length > 0 && <p className="mt-1 line-clamp-1 text-xs text-orange-800">{x.reasons.join(" · ")}</p>}
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <section className="card min-w-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold">Accounts waiting for approval</h2>
            <Link href="/admin/accounts" className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">Accounts <ArrowRight className="size-3.5" /></Link>
          </div>
          {!d ? <Skeleton /> : d.accounts.length === 0 ? <EmptyState icon={<Users className="size-7" />} title="All clear" body="No accounts are waiting for approval." /> : (
            <ul className="divide-y divide-line">
              {d.accounts.map((a) => (
                <li key={a.id}><Link href={`/admin/accounts/${a.id}`} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-canvas/60">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-bold text-brand-700">{a.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{a.fullName}</p>
                    <p className="text-xs text-muted">{a.role === "broker" ? "Broker" : "Seller"} · registered {when(a.createdAt)}</p>
                  </div>
                  <ArrowRight className="size-4 text-muted" />
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

const Skeleton = () => <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="space-y-2"><div className="skeleton h-4 w-2/3" /><div className="skeleton h-3 w-1/3" /></div>)}</div>;
