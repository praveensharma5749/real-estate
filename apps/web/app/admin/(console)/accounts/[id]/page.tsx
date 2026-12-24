"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, ImageOff, Mail, Phone, UserRound } from "lucide-react";
import { Alert, EmptyState, Spinner, StatusBadge, cn } from "@/components/ui";
import { DuplicateTag } from "@/components/Compare";
import { priceText } from "@/components/PropertyCard";
import { adminUrl, api, ApiError } from "@/lib/api";
import type { Account } from "@/lib/admin";
import type { Card } from "@/lib/types";

const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

// ADM-011: one user with details and all their listings (no approval since CHG-014).
export default function AdminAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [d, setD] = useState<{ account: Account; listings: Card[] } | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { api<{ account: Account; listings: Card[] }>(`/admin/accounts/${id}`).then(setD, (e) => { if (e instanceof ApiError && e.status === 404) setMissing(true); }); }, [id]);

  if (missing) return <Alert tone="error" title="Account not found">It may have been deleted.</Alert>;
  if (!d) return <div className="grid h-96 place-items-center"><Spinner className="size-7" /></div>;
  const a = d.account;

  return (
    <div className="animate-fade-up space-y-6">
      <Link href="/admin/accounts" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" />Accounts</Link>

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-center gap-4">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-brand-600 to-brand-800 text-lg font-bold text-white">{a.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</div>
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{a.fullName}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", a.role === "broker" ? "bg-sky-50 text-sky-800" : "bg-brand-50 text-brand-700")}>{a.role === "broker" ? "Broker" : "Seller"}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="card min-w-0">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold">Listings <span className="text-sm font-normal text-muted">({d.listings.length})</span></h2>
          </div>
          {d.listings.length === 0 ? <EmptyState icon={<Building2 className="size-7" />} title="No listings" body="This user has not added a property yet." /> : (
            <ul className="divide-y divide-line">
              {d.listings.map((c) => (
                <li key={c.id}><Link href={`/admin/listings/${c.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-canvas/60">
                  {c.coverImageId ? <img src={adminUrl.image(c.coverImageId, true)} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                    : <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-canvas text-muted"><ImageOff className="size-5" /></span>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.title || "Untitled draft"}</p>
                    <p className="truncate text-xs text-muted"><span className="font-mono">{c.ref}</span> · {[c.localityName, c.cityName].filter(Boolean).join(", ") || "No location"}</p>
                    {c.possibleDuplicate && <DuplicateTag className="mt-1" />}
                  </div>
                  <p className="hidden font-display font-bold text-brand-800 sm:block">{priceText(c)}</p>
                  <StatusBadge status={c.status} />
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          <div className="card space-y-1.5 p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold"><UserRound className="size-4 text-brand-600" />Details</p>
            <p className="flex items-center gap-1.5 pt-1 text-muted"><Mail className="size-3.5" />{a.email ?? "No email (joined on WhatsApp)"}</p>
            <p className="flex items-center gap-1.5 text-muted"><Phone className="size-3.5" />{a.mobile}</p>
            {a.role === "broker" && <p className="flex items-start gap-1.5 text-muted"><Building2 className="mt-0.5 size-3.5 shrink-0" />
              <span>{[a.agencyName, a.businessAddress, a.cityName].filter(Boolean).join(", ")} · {a.businessPhone}{a.businessEmail ? ` · ${a.businessEmail}` : ""}{a.reraAgentNumber ? ` · RERA ${a.reraAgentNumber}` : " · no RERA number"}</span></p>}
            <p className="text-xs text-muted">Registered {when(a.createdAt)}</p>
          </div>
        </aside>
      </div>

    </div>
  );
}
