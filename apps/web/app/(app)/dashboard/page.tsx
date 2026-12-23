"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Building2, CircleDot, Clock, FilePen, PauseCircle, Plus, Sparkles } from "lucide-react";
import { ActionMenu, PURPOSE_LABEL, Thumb, priceText, useListingActions } from "@/components/PropertyCard";
import { Alert, ButtonLink, EmptyState, StatusBadge, useConfirm, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { ReasonsLine, useReviewConfirm } from "@/components/ReviewDialog";
import { DuplicateTag } from "@/components/Compare";
import { useCanEdit, useSession } from "@/lib/session";
import type { Card } from "@/lib/types";

interface Dash { firstName: string; role: string; counts: { total: number; active: number; draft: number; inactive: number; sold: number; rented: number; inReview: number; changesNeeded: number }; recent: Card[] }

export default function DashboardPage() { return <Suspense><Dashboard /></Suspense>; }

function Dashboard() {
  const { user } = useSession();
  const welcome = useSearchParams().get("welcome") === "1";
  const [d, setD] = useState<Dash | null>(null);
  const [confirm, confirmNode] = useConfirm();
  const [ask, askNode] = useReviewConfirm();
  const toast = useToast();
  const load = useCallback(() => { api<Dash>("/dashboard").then(setD, () => toast("Could not load the dashboard. Refresh to try again.", "error")); }, [toast]);
  useEffect(load, [load]);
  const actionsFor = useListingActions(load, confirm, ask);
  const canEdit = useCanEdit();

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const stats = [
    { k: "total", label: "Total listings", icon: Building2, tone: "from-brand-600 to-brand-800 text-white", sub: "text-brand-100" },
    { k: "active", label: "Active", icon: CircleDot, tone: "bg-white", sub: "text-muted", dot: "bg-emerald-500" },
    { k: "draft", label: "Drafts", icon: FilePen, tone: "bg-white", sub: "text-muted", dot: "bg-amber-500" },
    { k: "inactive", label: "Inactive", icon: PauseCircle, tone: "bg-white", sub: "text-muted", dot: "bg-slate-400" },
  ] as const;

  return (
    <div className="animate-fade-up space-y-8">
      {confirmNode}{askNode}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-muted">{greet}</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Welcome, {d?.firstName ?? user.fullName.split(" ")[0]}</h1>
        </div>
        <ButtonLink href="/properties/new" size="lg" className="shadow-glow" disabled={!canEdit}><Plus className="size-4" />Add property</ButtonLink>
      </div>
      {d && d.counts.changesNeeded > 0 && (
        <Alert tone="error" title={`${d.counts.changesNeeded} listing${d.counts.changesNeeded > 1 ? "s need" : " needs"} changes`}>
          Our team asked for changes before {d.counts.changesNeeded > 1 ? "they go" : "it goes"} live. <Link href="/properties?status=changes_needed" className="font-semibold underline">See what to change</Link>
        </Alert>
      )}
      {welcome && canEdit && <Alert tone="success" title="Your account is ready">You can add your first property now — save it as a draft anytime and publish when it’s complete.</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.k} className={`relative overflow-hidden rounded-2xl p-5 shadow-soft ring-1 ring-line/70 ${s.k === "total" ? `bg-linear-to-br ${s.tone}` : s.tone}`}>
            <div className="flex items-center justify-between">
              <span className={`text-sm font-medium ${s.sub}`}>{s.label}</span>
              <s.icon className={`size-[18px] ${s.k === "total" ? "text-sand-300" : "text-muted"}`} />
            </div>
            {d ? <p className="mt-3 font-display text-4xl font-bold">{d.counts[s.k]}</p> : <div className="skeleton mt-4 h-9 w-14" />}
            {"dot" in s && <span className={`absolute bottom-0 left-5 h-1 w-10 rounded-t-full ${s.dot}`} />}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="card min-w-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold">Recent listings</h2>
            {d && d.counts.total > 0 && <Link href="/properties" className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">View all <ArrowRight className="size-3.5" /></Link>}
          </div>
          {!d ? (
            <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="flex gap-4"><div className="skeleton size-16" /><div className="flex-1 space-y-2"><div className="skeleton h-4 w-2/3" /><div className="skeleton h-3 w-1/3" /></div></div>)}</div>
          ) : d.recent.length === 0 ? (
            <EmptyState icon={<Building2 className="size-7" />} title="No properties yet" body="Add your first property. It takes a few minutes, and you can save a draft at any step."
              action={<ButtonLink href="/properties/new" disabled={!canEdit}><Plus className="size-4" />Add your first property</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-line">
              {d.recent.map((c) => (
                <li key={c.id} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-canvas/60">
                  <Link href={`/properties/${c.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                    <Thumb id={c.coverImageId} className="size-16 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{c.title || "Untitled draft"}</p>
                      <p className="truncate text-sm text-muted">{[c.typeName, c.purpose && PURPOSE_LABEL[c.purpose], c.localityName].filter(Boolean).join(" · ") || c.ref}</p>
                      <ReasonsLine status={c.status} reasons={c.reviewReasons} className="mt-0.5" />
                      {c.possibleDuplicate && <DuplicateTag className="mt-1" />}
                    </div>
                    <div className="hidden text-right sm:block">
                      <p className="font-display font-bold text-brand-800">{priceText(c)}</p>
                      <p className="font-mono text-[11px] text-muted">{c.ref}</p>
                    </div>
                    <StatusBadge status={c.status} className="hidden md:inline-flex" />
                  </Link>
                  <ActionMenu actions={actionsFor(c)} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl bg-brand-950 p-6 text-white">
            <div aria-hidden className="absolute -right-10 -top-10 size-40 rounded-full bg-sand-300/20 blur-2xl" />
            <Sparkles className="relative size-6 text-sand-300" />
            <h3 className="relative mt-4 text-lg font-semibold text-white">Quick add</h3>
            <p className="relative mt-1 text-sm text-brand-100/80">Start with the basics — title and type — and finish the rest later.</p>
            <Link href={canEdit ? "/properties/new" : "#"} aria-disabled={!canEdit} onClick={(e) => { if (!canEdit) e.preventDefault(); }} className={`${canEdit ? "" : "pointer-events-none opacity-50 "}relative mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-sand-300 px-4 text-sm font-semibold text-brand-950 transition hover:bg-sand-200`}><Plus className="size-4" />New listing</Link>
          </div>
          {d && (d.counts.inReview > 0 || d.counts.changesNeeded > 0) && (
            <div className="card p-5 text-sm">
              <p className="flex items-center gap-2 font-semibold"><Clock className="size-4 text-orange-600" />Review</p>
              <div className="mt-3 flex gap-6">
                <Link href="/properties?status=in_review" className="hover:underline"><p className="font-display text-2xl font-bold">{d.counts.inReview}</p><p className="text-muted">In review</p></Link>
                <Link href="/properties?status=changes_needed" className="hover:underline"><p className={`font-display text-2xl font-bold ${d.counts.changesNeeded ? "text-red-600" : ""}`}>{d.counts.changesNeeded}</p><p className="text-muted">Changes needed</p></Link>
              </div>
            </div>
          )}
          {d && (d.counts.sold > 0 || d.counts.rented > 0) && (
            <div className="card p-5 text-sm">
              <p className="font-semibold">Closed deals</p>
              <div className="mt-3 flex gap-6">
                <div><p className="font-display text-2xl font-bold">{d.counts.sold}</p><p className="text-muted">Sold</p></div>
                <div><p className="font-display text-2xl font-bold">{d.counts.rented}</p><p className="text-muted">Rented</p></div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
