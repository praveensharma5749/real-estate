"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BadgeCheck, CalendarDays, ChevronLeft, ChevronRight, FileText, MapPin, Pencil, Rocket, UserRound, X } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { WIZARD_STEPS, formatINR, pricePerUnit } from "@re/shared";
import { ActionMenu, PURPOSE_LABEL, Thumb, useListingActions } from "./PropertyCard";
import { MapPin as MapView } from "./MapPin";
import { Alert, Badge, Button, ButtonLink, Spinner, StatusBadge, cn, useConfirm, useToast } from "./ui";
import { api, ApiError, documentUrl, imageUrl, posterUrl, videoUrl } from "@/lib/api";
import { DuplicateCompare, ReviewNotice, submitWithReview, useReviewConfirm } from "./ReviewDialog";
import { QuestionAnswers, hasAnswers } from "./PropertyQuestions";
import { useMeta } from "@/lib/hooks";
import { useCanEdit, useSession } from "@/lib/session";
import type { ListingDetail, NeedsReview, Status } from "@/lib/types";

export function PropertyDetail({ id }: { id: number }) {
  const meta = useMeta();
  const { user } = useSession();
  const router = useRouter();
  const toast = useToast();
  const published = useSearchParams().get("published") === "1";
  const [l, setL] = useState<ListingDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [photo, setPhoto] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, confirmNode] = useConfirm();
  const [ask, askNode] = useReviewConfirm();
  const load = useCallback(() => api<ListingDetail>(`/listings/${id}`).then(setL, (e) => {
    if (!(e instanceof ApiError && e.status === 404)) return;
    if (loaded.current) router.replace("/properties"); else setMissing(true);   // deleted from this page
  }), [id, router]);
  const loaded = useRef(false);
  if (l) loaded.current = true;
  useEffect(() => { load(); }, [load]);
  const actionsFor = useListingActions(() => { load(); }, confirm, ask);
  const canEdit = useCanEdit();

  if (missing) return <div className="space-y-4"><Alert tone="error" title="Listing not found">It may have been deleted, or it belongs to another account.</Alert><ButtonLink href="/properties" variant="secondary"><ArrowLeft className="size-4" />My properties</ButtonLink></div>;
  if (!l || !meta) return <div className="grid h-96 place-items-center"><Spinner className="size-7" /></div>;

  const d = l.data;
  const type = meta.types.find((t) => t.id === d.basic.typeId);
  const purpose = meta.purposes.find((p) => p.id === d.basic.purposeId)?.code as "sale" | "rent" | "lease" | undefined;
  const unit = meta.areaUnits.find((u) => u.id === d.details.areaUnitId);
  const price = purpose === "sale" ? d.pricing.salePrice : d.pricing.monthlyRent;
  const ppu = purpose === "sale" ? pricePerUnit(d.pricing.salePrice, d.details.builtUpArea ?? d.details.plotArea) : null;
  const name = (list: { id: number; name: string }[], v?: number) => list.find((x) => x.id === v)?.name;
  const images = [...l.images].sort((a, b) => Number(b.isCover) - Number(a.isCover) || a.sortOrder - b.sortOrder);
  const amen = meta.amenityGroups.flatMap((g) => g.amenities).filter((a) => d.amenityIds.includes(a.id));
  const specs = (type?.fields ?? []).map((f) => {
    const v = (d.details as any)[f.key];
    if (v === undefined) return null;
    const shown = f.inputKind === "area" ? `${Number(v).toLocaleString("en-IN")} ${unit?.shortName ?? ""}` : f.inputKind === "date" ? new Date(v).toLocaleDateString("en-IN", { month: "short", year: "numeric", day: "numeric" })
      : f.key === "facingId" ? name(meta.facings, v) : f.key === "furnishingId" ? name(meta.furnishing, v) : f.key === "constructionStatusId" ? name(meta.constructionStatuses, v) : String(v);
    return { label: f.label, value: shown };
  }).filter(Boolean) as { label: string; value: string }[];
  const legal = [["Ownership", name(meta.ownershipTypes, d.legal.ownershipTypeId)], ["Documentation", name(meta.documentationStatuses, d.legal.documentationStatusId)],
    ["RERA no.", d.legal.reraNumber], ["Property ID", d.legal.propertyIdentifier]].filter(([, v]) => v) as [string, string][];

  async function publish() {
    setBusy(true);
    try {
      const done = await submitWithReview((confirm) => api<{ status: Status; needsReview?: NeedsReview }>(`/listings/${id}/publish`, { body: { confirm } }), ask);
      if (!done) return;
      toast(done === "in_review" ? "Sent for review. It goes live once approved." : "Your listing is live"); await load();
    }
    catch (e) { toast(e instanceof ApiError && e.errors.length ? "Some items are still missing" : e instanceof Error ? e.message : "Could not publish", "error"); }
    finally { setBusy(false); }
  }

  return (
    <div className="animate-fade-up space-y-6">
      {confirmNode}{askNode}
      <div className="flex items-center justify-between gap-3">
        <Link href="/properties" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" />My properties</Link>
        <div className="flex items-center gap-2">
          <ButtonLink href={`/properties/${id}/edit`} variant="secondary" size="sm" disabled={!canEdit}><Pencil className="size-4" />Edit</ButtonLink>
          <ActionMenu actions={actionsFor({ id, title: d.basic.title ?? null, ref: l.ref, status: l.status, purpose: purpose ?? null }).filter((a) => a.label !== "View" && a.label !== "Edit")} />
        </div>
      </div>

      {published && l.status === "active" && <Alert tone="success" title="Published">Your listing is now active.</Alert>}
      <ReviewNotice status={l.status} review={l.review} editHref={canEdit ? `/properties/${id}/edit` : undefined} />
      {l.possibleDuplicate && <DuplicateCompare listingId={l.id} />}
      {l.status === "draft" && canEdit && (
        l.publishErrors.length ? (
          <Alert tone="warn" title={`Draft · ${l.publishErrors.length} item${l.publishErrors.length > 1 ? "s" : ""} to complete before publishing`}>
            <ul className="mt-1 list-inside list-disc">{l.publishErrors.slice(0, 5).map((e) => <li key={e.field}>{e.message} <span className="opacity-70">({WIZARD_STEPS.find((s) => s.key === e.step)?.title})</span></li>)}</ul>
            <Link href={`/properties/${id}/edit`} className="mt-2 inline-block font-semibold underline">Continue editing</Link>
          </Alert>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-900"><BadgeCheck className="size-5" />This draft is complete and ready to publish.</p>
            <Button onClick={publish} loading={busy}><Rocket className="size-4" />Publish now</Button>
          </div>
        )
      )}

      {/* Gallery */}
      <div className="grid gap-2 overflow-hidden rounded-3xl sm:grid-cols-4 sm:grid-rows-2" style={{ maxHeight: 520 }}>
        {images.length === 0 ? <Thumb id={null} className="aspect-[16/7] rounded-3xl sm:col-span-4 sm:row-span-2" /> : images.slice(0, 5).map((img, i) => (
          <button key={img.id} onClick={() => setPhoto(i)} className={cn("relative overflow-hidden bg-canvas", i === 0 ? "aspect-[4/3] sm:col-span-2 sm:row-span-2 sm:aspect-auto" : "hidden aspect-[4/3] sm:block")}>
            <img src={imageUrl(img.id, i !== 0)} alt={`Photo ${i + 1}`} className="size-full object-cover transition duration-500 hover:scale-[1.02]" />
            {i === 4 && images.length > 5 && <span className="absolute inset-0 grid place-items-center bg-brand-950/55 text-lg font-semibold text-white">+{images.length - 5} photos</span>}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_21rem]">
        <div className="min-w-0 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={l.status} />
              {purpose && <Badge tone="brand">{PURPOSE_LABEL[purpose]}</Badge>}
              {type && <Badge>{type.name}</Badge>}
              <span className="font-mono text-xs text-muted">{l.ref}</span>
            </div>
            <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{d.basic.title || "Untitled draft"}</h1>
            {l.place && <p className="mt-2 flex items-center gap-1.5 text-muted"><MapPin className="size-4" />{[d.location.subLocality, l.place.localityName, l.place.cityName, l.place.stateName].filter(Boolean).join(", ")}</p>}
          </div>

          {l.video && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Video</h2>
              {l.video.status === "ready"
                ? <video controls preload="none" poster={posterUrl(l.video.id)} src={videoUrl(l.video.id)} className="mt-4 aspect-video w-full rounded-2xl bg-brand-950" />
                : <p className="mt-2 text-sm text-muted">{l.video.status === "processing" ? "Processing…" : "The video could not be processed. Remove it or upload it again."}</p>}
            </section>
          )}
          {specs.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Overview</h2>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                {specs.map((s) => <div key={s.label}><dt className="text-xs font-medium uppercase tracking-wide text-muted">{s.label}</dt><dd className="mt-0.5 font-semibold">{s.value}</dd></div>)}
              </dl>
            </section>
          )}
          {d.basic.description && <section className="card p-5 sm:p-6"><h2 className="text-lg font-semibold">About this property</h2><p className="mt-3 whitespace-pre-line leading-relaxed text-ink-soft">{d.basic.description}</p></section>}
          {amen.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Amenities</h2>
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{amen.map((a) => <li key={a.id} className="flex items-center gap-2.5 text-sm"><span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700">{a.icon && <DynamicIcon name={a.icon as IconName} className="size-4" />}</span>{a.name}</li>)}</ul>
            </section>
          )}
          {hasAnswers(meta, d.basic.categoryId, d.answers) && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Property questions</h2>
              <QuestionAnswers meta={meta} categoryId={d.basic.categoryId} answers={d.answers} className="mt-4" />
            </section>
          )}
          {d.location.lat !== undefined && d.location.lng !== undefined && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Location</h2>
              <p className="mt-1 text-sm text-muted">{[d.location.address, d.location.landmark && `near ${d.location.landmark}`, d.location.pin].filter(Boolean).join(", ")}</p>
              <MapView readOnly value={{ lat: d.location.lat, lng: d.location.lng }} className="mt-4 h-72 w-full overflow-hidden rounded-2xl ring-1 ring-line" />
            </section>
          )}
          {(legal.length > 0 || d.legal.remarks) && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-semibold">Additional information</h2>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">{legal.map(([k, v]) => <div key={k}><dt className="text-xs font-medium uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>)}</dl>
              {d.legal.remarks && <p className="mt-4 text-sm text-ink-soft">{d.legal.remarks}</p>}
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <p className="text-sm text-muted">{purpose === "sale" ? "Expected price" : purpose === "lease" ? "Lease rent" : "Monthly rent"}</p>
            <p className="mt-1 font-display text-3xl font-bold text-brand-800">{price ? formatINR(price) : "—"}{price && purpose !== "sale" && <span className="text-base font-medium text-muted"> /month</span>}</p>
            {ppu && unit && <p className="mt-1 text-sm text-muted">{formatINR(ppu, { short: false })} per {unit.shortName}</p>}
            <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              {d.pricing.securityDeposit !== undefined && <Row k="Security deposit" v={formatINR(d.pricing.securityDeposit, { short: false })} />}
              {d.pricing.maintenanceMonthly !== undefined && <Row k="Maintenance" v={`${formatINR(d.pricing.maintenanceMonthly, { short: false })}/mo${d.pricing.maintenanceIncluded ? " (included)" : ""}`} />}
              {d.pricing.leasePeriodMonths && <Row k="Lease period" v={`${d.pricing.leasePeriodMonths} months`} />}
              {d.pricing.lockInMonths !== undefined && <Row k="Lock-in" v={`${d.pricing.lockInMonths} months`} />}
              {d.pricing.charges.map((c, i) => <Row key={i} k={c.name} v={`${formatINR(c.amount, { short: false })} · ${name(meta.chargeFrequencies, c.frequencyId)}`} />)}
              <Row k="Negotiable" v={d.pricing.negotiable ? "Yes" : "No"} />
            </dl>
          </div>
          <div className="card p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold"><UserRound className="size-4 text-brand-600" />Listed by</p>
            {user.role === "broker"
              ? <p className="mt-2 text-ink-soft">Broker · owner {d.owner.ownerName ?? "not added"}{d.owner.ownerMobile ? ` (${d.owner.ownerMobile})` : ""}{d.owner.ownerAuthorised ? " · authorised" : ""}</p>
              : <p className="mt-2 text-ink-soft">Owner</p>}
            <p className="mt-3 flex items-center gap-2 text-xs text-muted"><CalendarDays className="size-3.5" />Created {new Date(l.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}{l.publishedAt && ` · published ${new Date(l.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}</p>
          </div>
          {l.documents.length > 0 && (
            <div className="card p-5">
              <p className="font-semibold">Documents <span className="text-xs font-normal text-muted">· private</span></p>
              <ul className="mt-3 space-y-2">{l.documents.map((doc) => (
                <li key={doc.id}><a href={documentUrl(doc.id)} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-canvas">
                  <span className="grid size-9 place-items-center rounded-lg bg-sand-100 text-sand-700"><FileText className="size-4" /></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{doc.typeName}</span><span className="block truncate text-xs text-muted">{doc.originalName}</span></span>
                </a></li>
              ))}</ul>
            </div>
          )}
        </aside>
      </div>

      {/* Lightbox */}
      {photo !== null && images[photo] && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-brand-950/95 p-4" role="dialog" aria-label="Photos" onClick={() => setPhoto(null)}>
          <button className="absolute right-4 top-4 grid size-11 place-items-center rounded-xl bg-white/10 text-white" aria-label="Close"><X className="size-5" /></button>
          <button onClick={(e) => { e.stopPropagation(); setPhoto((p) => (p! - 1 + images.length) % images.length); }} className="absolute left-3 grid size-11 place-items-center rounded-xl bg-white/10 text-white" aria-label="Previous"><ChevronLeft className="size-5" /></button>
          <img src={imageUrl(images[photo].id)} alt="" className="max-h-[85vh] max-w-full rounded-2xl object-contain" onClick={(e) => e.stopPropagation()} />
          <button onClick={(e) => { e.stopPropagation(); setPhoto((p) => (p! + 1) % images.length); }} className="absolute right-3 grid size-11 place-items-center rounded-xl bg-white/10 text-white" aria-label="Next"><ChevronRight className="size-5" /></button>
          <p className="absolute bottom-5 text-sm text-white/80">{photo + 1} / {images.length}</p>
        </div>
      )}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;
