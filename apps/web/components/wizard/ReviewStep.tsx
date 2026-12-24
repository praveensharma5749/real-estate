"use client";
import { AlertCircle, CheckCircle2, Pencil } from "lucide-react";
import { WIZARD_STEPS, formatINR, type FieldError, type StepKey } from "@re/shared";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { imageUrl } from "@/lib/api";
import type { ListingImage, ListingVideo, Status } from "@/lib/types";
import { purposeCode } from "./model";
import { QuestionAnswers, hasAnswers } from "../PropertyQuestions";
import type { StepProps } from "./steps";

export function ReviewStep({ meta, d, role, errs, images, video, status, goto }: StepProps & { errs: FieldError[]; images: ListingImage[]; video: ListingVideo | null; status: Status; goto: (k: StepKey) => void }) {
  // LST-020: flagged photos / video send the listing to review on publish
  const flagged = [
    ...images.flatMap((img, i) => (img.aiStatus === "flagged" || img.aiStatus === "error" ? [`Photo ${i + 1}`] : [])),
    ...(video && (video.aiStatus === "flagged" || video.aiStatus === "error") ? ["Video"] : []),
  ];
  const type = meta.types.find((t) => t.id === d.basic.typeId);
  const pc = purposeCode(meta, d.basic.purposeId);
  const unit = meta.areaUnits.find((u) => u.id === d.details.areaUnitId);
  const name = (list: { id: number; name: string }[], id?: number) => list.find((x) => x.id === id)?.name;
  const amen = meta.amenityGroups.flatMap((g) => g.amenities).filter((a) => d.amenityIds.includes(a.id));
  const steps = WIZARD_STEPS.filter((s) => s.key !== "review");

  const detailRows = (type?.fields ?? []).map((f) => {
    const v = (d.details as any)[f.key];
    if (v === undefined) return null;
    const shown = f.inputKind === "area" ? `${v.toLocaleString("en-IN")} ${unit?.shortName ?? ""}`
      : f.key === "facingId" ? name(meta.facings, v) : f.key === "furnishingId" ? name(meta.furnishing, v)
      : f.key === "constructionStatusId" ? name(meta.constructionStatuses, v) : String(v);
    return [f.label, shown] as const;
  }).filter(Boolean) as (readonly [string, string])[];

  const sections: { key: StepKey; title: string; rows: (readonly [string, string | undefined])[] }[] = [
    { key: "basic", title: "Basic information", rows: [["Title", d.basic.title], ["Type", type?.name], ["Listing for", pc ? { sale: "Sale", rent: "Rent", lease: "Lease" }[pc] : undefined],
      ...(role === "broker" ? [["Owner", d.owner.ownerName ? `${d.owner.ownerName} · ${d.owner.ownerMobile ?? ""}` : undefined] as const] : [])] },
    { key: "location", title: "Location", rows: [["Address", [d.location.address, d.location.subLocality, d.location.landmark].filter(Boolean).join(", ") || undefined], ["PIN", d.location.pin], ["Map pin", d.location.lat !== undefined ? "Placed" : undefined]] },
    { key: "details", title: "Property details", rows: detailRows },
    { key: "pricing", title: "Pricing", rows: [
      [pc === "sale" ? "Expected price" : "Monthly rent", formatINR(pc === "sale" ? d.pricing.salePrice : d.pricing.monthlyRent, { short: false })],
      ...(pc !== "sale" ? [["Security deposit", d.pricing.securityDeposit !== undefined ? formatINR(d.pricing.securityDeposit, { short: false }) : undefined] as const] : []),
      ...(pc === "lease" ? [["Lease / lock-in", d.pricing.leasePeriodMonths ? `${d.pricing.leasePeriodMonths} / ${d.pricing.lockInMonths ?? 0} months` : undefined] as const] : []),
      ["Maintenance", d.pricing.maintenanceMonthly !== undefined ? `${formatINR(d.pricing.maintenanceMonthly, { short: false })} / month` : undefined],
      ["Negotiable", d.pricing.negotiable ? "Yes" : "No"],
    ] },
  ];

  return (
    <div className="space-y-6">
      {errs.length === 0 ? (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">{status === "changes_needed" ? "Ready to submit again" : "Ready to publish"}</p>
            <p className="text-sm opacity-90">{status === "changes_needed" ? "Submitting runs the checks again and sends the listing to our team."
              : "Everything required is complete. Publishing makes the listing active at once, unless a photo or the video is flagged or another listing has the same address: then our team reviews it first."}</p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
          <p className="flex items-center gap-2 font-semibold"><AlertCircle className="size-5" />{errs.length} item{errs.length > 1 ? "s" : ""} to complete before publishing</p>
          <ul className="mt-3 space-y-3">
            {steps.map((s) => {
              const list = errs.filter((e) => e.step === s.key);
              if (!list.length) return null;
              return (
                <li key={s.key}>
                  <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{s.title}</p>
                    <button onClick={() => goto(s.key)} className="text-sm font-semibold text-brand-700 hover:underline">Fix</button></div>
                  <ul className="mt-1 list-inside list-disc text-sm opacity-90">{list.map((e) => <li key={e.field}>{e.message}</li>)}</ul>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {flagged.length > 0 && (
        <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-950">
          <p className="font-semibold">Flagged by the AI check: {flagged.join(", ")}</p>
          <p className="mt-0.5 opacity-90">You can replace {flagged.length > 1 ? "them" : "it"} on the Images step, or publish and our team will review the listing before it goes live.</p>
          <button onClick={() => goto("media")} className="mt-1 font-semibold underline">Go to Images</button>
        </div>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {images.slice(0, 6).map((i) => <img key={i.id} src={imageUrl(i.id, true)} alt="" className="aspect-square w-full rounded-xl object-cover" />)}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((s) => (
          <div key={s.key} className="rounded-2xl border border-line p-5">
            <div className="flex items-center justify-between"><h3 className="font-semibold">{s.title}</h3>
              <button onClick={() => goto(s.key)} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><Pencil className="size-3.5" />Edit</button></div>
            <dl className="mt-3 space-y-2 text-sm">
              {s.rows.length === 0 && <p className="text-muted">Nothing added yet.</p>}
              {s.rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v ?? <span className="text-muted">—</span>}</dd></div>)}
            </dl>
          </div>
        ))}
      </div>

      {hasAnswers(meta, d.basic.categoryId, d.answers) && (
        <div className="rounded-2xl border border-line p-5">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Property questions</h3><button onClick={() => goto("details")} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><Pencil className="size-3.5" />Edit</button></div>
          <QuestionAnswers meta={meta} categoryId={d.basic.categoryId} answers={d.answers} className="mt-3" />
        </div>
      )}

      {amen.length > 0 && (
        <div className="rounded-2xl border border-line p-5">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Amenities</h3><button onClick={() => goto("amenities")} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"><Pencil className="size-3.5" />Edit</button></div>
          <div className="mt-3 flex flex-wrap gap-2">{amen.map((a) => <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-800">{a.icon && <DynamicIcon name={a.icon as IconName} className="size-3.5" />}{a.name}</span>)}</div>
        </div>
      )}
    </div>
  );
}
