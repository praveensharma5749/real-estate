"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Copy, FileText, History, MapPin, ShieldCheck, Undo2, UserRound } from "lucide-react";
import type { ListingInput } from "@re/shared";
import { formatINR } from "@re/shared";
import { AiFlag } from "@/components/ReviewDialog";
import { CompareTable, DuplicateTag } from "@/components/Compare";
import { MapPin as MapView } from "@/components/MapPin";
import { QuestionAnswers, hasAnswers } from "@/components/PropertyQuestions";
import { Alert, Badge, Button, Checkbox, Dialog, Spinner, StatusBadge, Textarea, cn, useToast } from "@/components/ui";
import { adminUrl, api, ApiError } from "@/lib/api";
import { useMeta } from "@/lib/hooks";
import type { AiStatus, CompareRow, Status } from "@/lib/types";

interface Img { id: number; isCover: boolean; aiStatus: AiStatus; aiReason: string | null }
interface Vid { id: number; status: "processing" | "ready" | "failed"; durationSec: number | null; aiStatus: AiStatus; aiReason: string | null; error: string | null }
interface Dup {
  id: number; ref: string; title: string | null; status: Status; owner: { fullName: string; role: "seller" | "broker" }; sameOwner: boolean;
  rows: CompareRow[];
}
interface Hist { action: "submitted" | "approved" | "rejected" | "not_duplicate"; actor: "owner" | "system" | "admin"; reasons: string[]; note: string | null; createdAt: string; adminUsername: string | null }
interface AdminListing {
  id: number; ref: string; status: Status; possibleDuplicate: boolean; publishedAt: string | null; createdAt: string; updatedAt: string;
  owner: { id: number; fullName: string; role: "seller" | "broker"; email: string | null; mobile: string; agencyName: string | null; reraAgentNumber: string | null };
  data: ListingInput; place: { localityName: string; cityName: string; stateName: string } | null;
  images: Img[]; video: Vid | null; documents: { id: number; typeName: string; originalName: string }[]; history: Hist[]; duplicates: Dup[];
}

// Same list as the API (ADM-003)
const REJECT_REASONS = ["Images are not correct", "Images or video look AI-generated", "Duplicate listing", "Details look wrong"];

export default function AdminListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const meta = useMeta();
  const toast = useToast();
  const [l, setL] = useState<AdminListing | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<"" | "approve" | "reject" | "unique">("");
  const [rejecting, setRejecting] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  const load = useCallback(() => api<AdminListing>(`/admin/listings/${id}`).then(setL, (e) => { if (e instanceof ApiError && e.status === 404) setMissing(true); }), [id]);
  useEffect(() => { load(); }, [load]);
  // ADM-002: refresh while a photo or the video is still being checked
  const checking = !!l && (l.images.some((i) => i.aiStatus === "pending") || l.video?.status === "processing" || l.video?.aiStatus === "pending");
  useEffect(() => {
    if (!checking) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [checking, load]);

  if (missing) return <Alert tone="error" title="Listing not found">It may have been deleted by its owner.</Alert>;
  if (!l || !meta) return <div className="grid h-96 place-items-center"><Spinner className="size-7" /></div>;

  async function approve() {
    setBusy("approve");
    try { await api(`/admin/listings/${id}/approve`, { body: {} }); toast("Approved. The listing is live."); }
    catch (e) { toast(e instanceof Error ? e.message : "Could not approve", "error"); }
    finally { setBusy(""); load(); }
  }
  // ADM-007: only the admin clears the tag; the listing stays where it is
  async function notDuplicate() {
    setBusy("unique");
    try { await api(`/admin/listings/${id}/not-duplicate`, { body: {} }); toast("Marked as not a duplicate"); }
    catch (e) { toast(e instanceof Error ? e.message : "Could not update", "error"); }
    finally { setBusy(""); load(); }
  }
  async function reject() {
    if (!reasons.length && !note.trim()) { setRejectError("Choose at least one reason or write a note"); return; }
    setBusy("reject");
    try {
      await api(`/admin/listings/${id}/reject`, { body: { reasons, note: note.trim() || undefined } });
      toast("Sent back to the owner"); setRejecting(false); setReasons([]); setNote("");
    } catch (e) { toast(e instanceof Error ? e.message : "Could not send back", "error"); setRejecting(false); }
    finally { setBusy(""); load(); }
  }

  const d = l.data;
  const name = (list: { id: number; name: string }[], v?: number) => list.find((x) => x.id === v)?.name;
  const type = meta.types.find((t) => t.id === d.basic.typeId);
  const purpose = meta.purposes.find((p) => p.id === d.basic.purposeId);
  const unit = meta.areaUnits.find((u) => u.id === d.details.areaUnitId);
  const specs = (type?.fields ?? []).flatMap((f) => {
    const v = (d.details as any)[f.key];
    if (v === undefined) return [];
    const shown = f.inputKind === "area" ? `${Number(v).toLocaleString("en-IN")} ${unit?.shortName ?? ""}` : f.key === "facingId" ? name(meta.facings, v)
      : f.key === "furnishingId" ? name(meta.furnishing, v) : f.key === "constructionStatusId" ? name(meta.constructionStatuses, v) : String(v);
    return [[f.label, shown ?? "—"] as const];
  });
  const amen = meta.amenityGroups.flatMap((g) => g.amenities).filter((a) => d.amenityIds.includes(a.id)).map((a) => a.name);
  const lastSubmit = [...l.history].reverse().find((h) => h.action === "submitted");
  const waiting = l.status === "in_review";

  return (
    <div className="animate-fade-up space-y-6">
      <Link href={waiting ? "/admin/reviews" : "/admin/listings"} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" />{waiting ? "Review queue" : "Listings"}</Link>

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={l.status} />{l.possibleDuplicate && <DuplicateTag />}{purpose && <Badge tone="brand">{purpose.name}</Badge>}{type && <Badge>{type.name}</Badge>}<span className="font-mono text-xs text-muted">{l.ref}</span></div>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{d.basic.title || "Untitled"}</h1>
          {l.place && <p className="mt-1 flex items-center gap-1.5 text-muted"><MapPin className="size-4" />{[d.location.address, d.location.subLocality, l.place.localityName, l.place.cityName, l.place.stateName].filter(Boolean).join(", ")}</p>}
        </div>
        {waiting && (
          <div className="flex shrink-0 gap-2">
            <Button variant="secondary" onClick={() => { setRejectError(null); setRejecting(true); }} disabled={!!busy}><Undo2 className="size-4" />Send back</Button>
            <Button onClick={approve} loading={busy === "approve"} disabled={!!busy}><CheckCircle2 className="size-4" />Approve</Button>
          </div>
        )}
      </div>

      {waiting && lastSubmit && (
        <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-950">
          <p className="font-semibold">Why it is waiting</p>
          <ul className="mt-1 list-inside list-disc">{lastSubmit.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}

      {/* ADM-007: possible duplicates, compared in full */}
      {l.possibleDuplicate && (
        <section className="card space-y-4 border-sky-200 p-5 ring-1 ring-sky-200">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 font-semibold"><Copy className="size-4 text-sky-700" />Possibly duplicate</h2>
              <p className="text-sm text-muted">Compare with the listings below. If they are different properties, mark this listing as not a duplicate, then approve or send back as usual.</p>
            </div>
            <Button variant="secondary" onClick={notDuplicate} loading={busy === "unique"} disabled={!!busy} className="shrink-0"><ShieldCheck className="size-4" />Not a duplicate</Button>
          </div>
          {l.duplicates.length === 0 && <p className="text-sm text-muted">The matching listing is gone (deleted or changed back to a draft).</p>}
          {l.duplicates.map((x) => (
            <div key={x.id} className="space-y-3 rounded-2xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">Compared with <Link href={`/admin/listings/${x.id}`} className="font-mono text-brand-700 hover:underline">{x.ref}</Link>
                  <span className="font-normal text-muted"> · {x.title || "Untitled"} · {x.sameOwner ? "same owner" : `${x.owner.role === "broker" ? "broker" : "seller"} ${x.owner.fullName}`}</span></p>
                <StatusBadge status={x.status} />
              </div>
              <p className="text-sm text-muted">Same address</p>
              <CompareTable rows={x.rows} thisLabel={`This listing (${l.ref})`} otherLabel={x.ref} />
            </div>
          ))}
        </section>
      )}

      <section className="card p-5">
        <h2 className="font-semibold">Photos <span className="text-sm font-normal text-muted">({l.images.length})</span></h2>
        <ul className="mt-4 grid grid-cols-2 items-start gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {l.images.map((img, i) => (
            <li key={img.id} className={cn("overflow-hidden rounded-2xl ring-1", img.aiStatus === "clear" ? "ring-line" : "ring-2 ring-orange-300")}>
              <a href={adminUrl.image(img.id)} target="_blank" rel="noreferrer" className="relative block">
                <img src={adminUrl.image(img.id, true)} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
                <span className="absolute left-2 top-2 rounded-lg bg-white/90 px-2 py-0.5 text-[11px] font-semibold">Photo {i + 1}{img.isCover ? " · cover" : ""}</span>
              </a>
              <AiFlag status={img.aiStatus} reason={img.aiReason} className="bg-orange-50 px-3 py-2" />
            </li>
          ))}
        </ul>
      </section>

      {l.video && (
        <section className="card p-5">
          <h2 className="font-semibold">Video</h2>
          {l.video.status === "ready"
            ? <video controls preload="none" poster={adminUrl.poster(l.video.id)} src={adminUrl.video(l.video.id)} className="mt-4 aspect-video w-full max-w-2xl rounded-2xl bg-brand-950" />
            : <p className="mt-2 text-sm text-muted">{l.video.status === "processing" ? "Processing…" : l.video.error ?? "Could not be processed"}</p>}
          <AiFlag status={l.video.aiStatus} reason={l.video.aiReason} className="mt-3" />
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <section className="card p-5">
            <h2 className="font-semibold">Details</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              <Item k={purpose?.code === "sale" ? "Price" : "Monthly rent"} v={formatINR(purpose?.code === "sale" ? d.pricing.salePrice : d.pricing.monthlyRent, { short: false })} />
              {d.pricing.securityDeposit !== undefined && <Item k="Security deposit" v={formatINR(d.pricing.securityDeposit, { short: false })} />}
              {specs.map(([k, v]) => <Item key={k} k={k} v={v} />)}
              <Item k="PIN" v={d.location.pin} />
              {d.legal.reraNumber && <Item k="RERA no." v={d.legal.reraNumber} />}
            </dl>
            {d.basic.description && <p className="mt-4 whitespace-pre-line text-sm text-ink-soft">{d.basic.description}</p>}
            {amen.length > 0 && <p className="mt-4 text-sm"><span className="text-muted">Amenities:</span> {amen.join(", ")}</p>}
          </section>
          {hasAnswers(meta, d.basic.categoryId, d.answers) && (
            <section className="card p-5">
              <h2 className="font-semibold">Property questions</h2>
              <QuestionAnswers meta={meta} categoryId={d.basic.categoryId} answers={d.answers} className="mt-4" />
            </section>
          )}
          {d.location.lat !== undefined && d.location.lng !== undefined && (
            <section className="card p-5">
              <h2 className="font-semibold">Map pin</h2>
              <MapView readOnly value={{ lat: d.location.lat, lng: d.location.lng }} className="mt-4 h-64 w-full overflow-hidden rounded-2xl ring-1 ring-line" />
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold"><UserRound className="size-4 text-brand-600" />{l.owner.role === "broker" ? "Broker" : "Seller"}</p>
            <Link href={`/admin/accounts/${l.owner.id}`} className="mt-2 block font-medium hover:text-brand-700 hover:underline">{l.owner.fullName}</Link>
            <p className="text-muted">{l.owner.email ?? "No email (joined on WhatsApp)"}</p>
            <p className="text-muted">{l.owner.mobile}</p>
            {l.owner.agencyName && <p className="mt-1 text-muted">{l.owner.agencyName}{l.owner.reraAgentNumber ? ` · RERA ${l.owner.reraAgentNumber}` : ""}</p>}
            {l.owner.role === "broker" && d.owner.ownerName && <p className="mt-2 border-t border-line pt-2">Property owner: {d.owner.ownerName}{d.owner.ownerMobile ? ` (${d.owner.ownerMobile})` : ""}</p>}
          </div>
          {l.documents.length > 0 && (
            <div className="card p-5">
              <p className="font-semibold">Documents</p>
              <ul className="mt-3 space-y-2">{l.documents.map((doc) => (
                <li key={doc.id}><a href={adminUrl.document(doc.id)} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl p-2 hover:bg-canvas">
                  <span className="grid size-9 place-items-center rounded-lg bg-sand-100 text-sand-700"><FileText className="size-4" /></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{doc.typeName}</span><span className="block truncate text-xs text-muted">{doc.originalName}</span></span>
                </a></li>
              ))}</ul>
            </div>
          )}
          {/* ADM-004 */}
          <div className="card p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold"><History className="size-4 text-brand-600" />History</p>
            <ol className="mt-3 space-y-3">
              {l.history.map((h, i) => (
                <li key={i} className="border-l-2 border-line pl-3">
                  <p className="font-medium">{{ submitted: "Submitted for review", approved: "Approved", rejected: "Sent back", not_duplicate: "Marked not a duplicate" }[h.action]} <span className="font-normal text-muted">by {h.actor === "admin" ? h.adminUsername ?? "admin" : h.actor === "system" ? "the checks" : "the owner"}</span></p>
                  <p className="text-xs text-muted">{new Date(h.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                  {h.reasons.length > 0 && <ul className="mt-1 list-inside list-disc text-ink-soft">{h.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                  {h.note && <p className="mt-1 text-ink-soft">“{h.note}”</p>}
                </li>
              ))}
              {l.history.length === 0 && <li className="text-muted">No reviews yet.</li>}
            </ol>
          </div>
        </aside>
      </div>

      <Dialog open={rejecting} onClose={() => setRejecting(false)} title="Send back to the owner"
        footer={<><Button variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button><Button variant="danger" onClick={reject} loading={busy === "reject"}>Send back</Button></>}>
        <p>The listing becomes <b>Changes needed</b>. The owner sees these reasons and your note.</p>
        <div className="mt-4 space-y-3">
          {REJECT_REASONS.map((r) => <Checkbox key={r} label={r} checked={reasons.includes(r)} onChange={(on) => { setRejectError(null); setReasons((x) => (on ? [...x, r] : x.filter((y) => y !== r))); }} />)}
          <Textarea label="Note" optional rows={3} maxLength={1000} value={note} onChange={(e) => { setRejectError(null); setNote(e.target.value); }} error={rejectError ?? undefined} />
        </div>
      </Dialog>
    </div>
  );
}

const Item = ({ k, v }: { k: string; v?: string }) => <div><dt className="text-xs font-medium uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 font-semibold">{v || "—"}</dd></div>;
