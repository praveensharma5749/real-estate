"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, CheckCircle2, History, ImageOff, Mail, Phone, UserRound, XCircle } from "lucide-react";
import { Alert, Button, Dialog, EmptyState, Spinner, StatusBadge, Textarea, cn, useToast } from "@/components/ui";
import { DuplicateTag } from "@/components/Compare";
import { priceText } from "@/components/PropertyCard";
import { adminUrl, api, ApiError } from "@/lib/api";
import { APPROVAL, type Account } from "@/lib/admin";
import type { Card } from "@/lib/types";

const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

// ADM-011: one user with details, approval history and all their listings; approve or reject as in ADM-006.
export default function AdminAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const [d, setD] = useState<{ account: Account; listings: Card[] } | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const load = useCallback(() => api<{ account: Account; listings: Card[] }>(`/admin/accounts/${id}`).then(setD, (e) => { if (e instanceof ApiError && e.status === 404) setMissing(true); }), [id]);
  useEffect(() => { load(); }, [load]);

  if (missing) return <Alert tone="error" title="Account not found">It may have been deleted.</Alert>;
  if (!d) return <div className="grid h-96 place-items-center"><Spinner className="size-7" /></div>;
  const a = d.account;

  async function approve() {
    setBusy(true);
    try { await api(`/admin/accounts/${a.id}/approve`, { body: {} }); toast(`${a.fullName} approved`); }
    catch (e) { toast(e instanceof Error ? e.message : "Could not approve", "error"); }
    finally { setBusy(false); load(); }
  }
  async function reject() {
    if (!reason.trim()) { setReasonError("Write the reason the user will see"); return; }
    setBusy(true);
    try { await api(`/admin/accounts/${a.id}/reject`, { body: { reason } }); toast(`${a.fullName} not approved`); setRejecting(false); }
    catch (e) { if (e instanceof ApiError && e.errors.length) setReasonError(e.errors[0].message); else { toast(e instanceof Error ? e.message : "Could not reject", "error"); setRejecting(false); } }
    finally { setBusy(false); load(); }
  }

  return (
    <div className="animate-fade-up space-y-6">
      <Link href="/admin/accounts?status=all" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" />Accounts</Link>

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-center gap-4">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-brand-600 to-brand-800 text-lg font-bold text-white">{a.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</div>
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{a.fullName}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", a.role === "broker" ? "bg-sky-50 text-sky-800" : "bg-brand-50 text-brand-700")}>{a.role === "broker" ? "Broker" : "Seller"}</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", APPROVAL[a.approvalStatus].cls)}>{APPROVAL[a.approvalStatus].label}</span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          {a.approvalStatus === "pending" && <Button variant="secondary" onClick={() => { setReason(""); setReasonError(null); setRejecting(true); }} disabled={busy}><XCircle className="size-4" />Reject</Button>}
          {a.approvalStatus !== "approved" && <Button onClick={approve} loading={busy && !rejecting} disabled={busy}><CheckCircle2 className="size-4" />Approve</Button>}
        </div>
      </div>
      {a.approvalStatus === "rejected" && a.approvalReason && <Alert tone="error" title="Not approved">Reason given: {a.approvalReason}</Alert>}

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
          <div className="card p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold"><History className="size-4 text-brand-600" />Approval history</p>
            <ol className="mt-3 space-y-2">
              {a.history.map((h, i) => <li key={i} className="border-l-2 border-line pl-3"><p className="font-medium">{h.action === "approved" ? "Approved" : "Not approved"} <span className="font-normal text-muted">by {h.adminUsername}</span></p>
                <p className="text-xs text-muted">{when(h.createdAt)}</p>{h.reason && <p className="mt-0.5 text-ink-soft">“{h.reason}”</p>}</li>)}
              {a.history.length === 0 && <li className="text-muted">No decisions yet.</li>}
            </ol>
          </div>
        </aside>
      </div>

      <Dialog open={rejecting} onClose={() => setRejecting(false)} title={`Do not approve ${a.fullName}?`}
        footer={<><Button variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button><Button variant="danger" onClick={reject} loading={busy}>Reject account</Button></>}>
        <p>The user can still log in but cannot add or change properties. They see this reason on their dashboard.</p>
        <div className="mt-4"><Textarea label="Reason" rows={3} maxLength={1000} value={reason} onChange={(e) => { setReasonError(null); setReason(e.target.value); }} error={reasonError ?? undefined} /></div>
      </Dialog>
    </div>
  );
}
