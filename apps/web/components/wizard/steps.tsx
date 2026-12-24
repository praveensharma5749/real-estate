"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, Check, LandPlot, Home, LocateFixed, MapPinned, Plus, Trash2 } from "lucide-react";
import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import { AREA_KEYS, formatINR, pricePerUnit } from "@re/shared";
import { Button, Checkbox, Field, Input, SectionHeading, Segmented, Select, Textarea, cn } from "../ui";
import { MapPin } from "../MapPin";
import { QuestionsForm } from "../PropertyQuestions";
import { useLookup, type CityRow, type LocalityRow, type StateRow } from "@/lib/hooks";
import type { Meta } from "@/lib/types";
import { api } from "@/lib/api";
import { purposeCode, type Draft } from "./model";
import type { Place } from "./Wizard";

export interface StepProps { meta: Meta; d: Draft; update: (fn: (x: Draft) => Draft) => void; errors: Record<string, string>; role: "seller" | "broker" }

const num = (v: string) => (v === "" ? undefined : Number(v));
const CAT_ICON: Record<string, any> = { residential: Home, commercial: Building2, land: LandPlot };
const CAT_HINT: Record<string, string> = { residential: "Flats, houses, villas", commercial: "Offices, shops, warehouses", land: "Plots and farmland" };

// ---------------------------------------------------------------- 1. Basic (LST-003)
export function BasicStep({ meta, d, update, errors, role }: StepProps) {
  const b = d.basic;
  const setB = (p: Partial<Draft["basic"]>) => update((x) => ({ ...x, basic: { ...x.basic, ...p } }));
  const types = meta.types.filter((t) => t.categoryId === b.categoryId);
  const type = meta.types.find((t) => t.id === b.typeId);
  const purposes = meta.purposes.filter((p) => !type || type.purposeIds.includes(p.id));
  const hasFurnishing = type?.fields.some((f) => f.key === "furnishingId");
  const furnReq = type?.fields.find((f) => f.key === "furnishingId")?.required;

  function chooseType(id: number) {
    const t = meta.types.find((x) => x.id === id)!;
    setB({ typeId: id, categoryId: t.categoryId, purposeId: b.purposeId && t.purposeIds.includes(b.purposeId) ? b.purposeId : undefined });
  }

  return (
    <div className="space-y-7">
      <Field label="Property category" required error={errors["basic.categoryId"]}>
        <div className="grid gap-3 sm:grid-cols-3">
          {meta.categories.map((c) => {
            const Icon = CAT_ICON[c.code] ?? Building2;
            const on = b.categoryId === c.id;
            return (
              <button key={c.id} type="button" onClick={() => setB({ categoryId: c.id, typeId: b.categoryId === c.id ? b.typeId : undefined })}
                className={cn("flex items-center gap-3 rounded-2xl border p-4 text-left transition", on ? "border-brand-600 bg-brand-50/70 ring-4 ring-brand-100" : "border-line hover:border-brand-200")}>
                <span className={cn("grid size-10 place-items-center rounded-xl", on ? "bg-brand-700 text-white" : "bg-canvas text-muted")}><Icon className="size-5" /></span>
                <span><span className="block text-sm font-semibold">{c.name}</span><span className="text-xs text-muted">{CAT_HINT[c.code]}</span></span>
              </button>
            );
          })}
        </div>
      </Field>

      {b.categoryId && (
        <Field label="Property type" required error={errors["basic.typeId"]}>
          <div className="flex flex-wrap gap-2">
            {types.map((t) => (
              <button key={t.id} type="button" onClick={() => chooseType(t.id)}
                className={cn("rounded-full border px-4 py-2 text-sm font-medium transition", b.typeId === t.id ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-ink-soft hover:border-brand-300")}>
                {t.name}
              </button>
            ))}
          </div>
        </Field>
      )}
      {!b.categoryId && errors["basic.typeId"] && <p className="text-[13px] text-red-600" role="alert">{errors["basic.typeId"]}</p>}

      <Field label="Listing for" required error={errors["basic.purposeId"]}>
        <Segmented value={b.purposeId} onChange={(v) => setB({ purposeId: v })} options={purposes.map((p) => ({ value: p.id, label: p.name }))} />
        {type && type.purposeIds.length < meta.purposes.length && <p className="mt-1.5 text-[13px] text-muted">{type.name} can be listed for {purposes.map((p) => p.name.toLowerCase()).join(" or ")}.</p>}
      </Field>

      <Input label="Title" required value={b.title ?? ""} maxLength={100} onChange={(e) => setB({ title: e.target.value || undefined })}
        error={errors["basic.title"]} placeholder="e.g. Sunny 3 BHK corner flat near Central Park" hint={`${(b.title ?? "").length}/100 · at least 10 characters`} />
      <Textarea label="Description" optional value={b.description ?? ""} maxLength={4000} rows={5} onChange={(e) => setB({ description: e.target.value || undefined })}
        error={errors["basic.description"]} placeholder="What makes it special? Light, views, recent renovation, nearby schools and transport…" hint={`${(b.description ?? "").length}/4000`} />

      {hasFurnishing && (
        <Field label="Furnishing" required={furnReq} optional={!furnReq} error={errors["details.furnishingId"]}>
          <Segmented value={d.details.furnishingId} onChange={(v) => update((x) => ({ ...x, details: { ...x.details, furnishingId: v } }))}
            options={meta.furnishing.map((f) => ({ value: f.id, label: f.name }))} />
        </Field>
      )}

      {role === "broker" && (
        <div className="space-y-5 rounded-2xl border border-sand-200 bg-sand-50/60 p-5">
          <div><p className="font-semibold">Property owner</p><p className="text-sm text-muted">Required for broker listings. Not shown publicly.</p></div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Owner’s name" required value={d.owner.ownerName ?? ""} onChange={(e) => update((x) => ({ ...x, owner: { ...x.owner, ownerName: e.target.value || undefined } }))} error={errors["owner.ownerName"]} />
            <Input label="Owner’s mobile" required type="tel" prefix="+91" value={d.owner.ownerMobile ?? ""} onChange={(e) => update((x) => ({ ...x, owner: { ...x.owner, ownerMobile: e.target.value || undefined } }))} error={errors["owner.ownerMobile"]} />
          </div>
          <Checkbox checked={d.owner.ownerAuthorised === true} onChange={(v) => update((x) => ({ ...x, owner: { ...x.owner, ownerAuthorised: v || undefined } }))}
            label="The owner has authorised me to list this property" error={errors["owner.ownerAuthorised"]} />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 2. Location (LST-004)
export function LocationStep({ meta, d, update, errors, place, setPlace }: StepProps & { place: Place; setPlace: (p: Place) => void }) {
  const l = d.location;
  const setL = (p: Partial<Draft["location"]>) => update((x) => ({ ...x, location: { ...x.location, ...p } }));
  const india = meta.countries[0];
  const states = useLookup<StateRow>(india ? `/meta/states?country=${india.id}` : null);
  const cities = useLookup<CityRow>(place.stateId ? `/meta/cities?state=${place.stateId}` : null);
  const locs = useLookup<LocalityRow>(place.cityId ? `/meta/localities?city=${place.cityId}` : null);
  const city = cities?.find((c) => c.id === place.cityId);
  const centre = city?.centreLat != null && city.centreLng != null ? { lat: city.centreLat, lng: city.centreLng } : null;
  const pin = l.lat !== undefined && l.lng !== undefined ? { lat: l.lat, lng: l.lng } : undefined;

  // LST-018: place the pin from the address until the user places it themselves (or it was saved with a pin).
  const [manual, setManual] = useState(pin !== undefined);
  const [note, setNote] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const seq = useRef(0);
  useEffect(() => () => { seq.current++; }, []);   // a lookup that finishes after leaving this step is ignored
  async function pinFromAddress(force = false, localityId = l.localityId) {
    if (!localityId || (manual && !force) || (!force && !l.address?.trim())) return;
    const n = ++seq.current;
    setLocating(true);
    try {
      const q = new URLSearchParams({ localityId: String(localityId) });
      if (l.address?.trim()) q.set("address", l.address.trim());
      if (l.subLocality?.trim()) q.set("subLocality", l.subLocality.trim());
      if (l.pin?.length === 6) q.set("pin", l.pin);
      const r = await api<{ pin: { lat: number; lng: number } | null; precision: "address" | "locality" | null }>(`/geocode?${q}`);
      if (n !== seq.current) return;
      if (r.pin) {
        setL(r.pin);
        setManual(false);
        setNote(r.precision === "address" ? "Pin placed from your address. Drag it to the exact spot."
          : "We couldn't find the exact address, so the pin is at the locality. Drag it to the exact spot.");
      } else setNote(force ? "We couldn't find this address on the map. Click the map to drop the pin." : null);
    } catch { if (n === seq.current && force) setNote("We couldn't look up the address. Click the map to drop the pin."); }
    finally { if (n === seq.current) setLocating(false); }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-3">
        <Select label="State" required value={place.stateId ?? ""} placeholder="Select state"
          onChange={(e) => { setPlace({ stateId: num(e.target.value) }); setL({ localityId: undefined }); }}
          options={(states ?? []).map((s) => ({ value: s.id, label: s.name }))} />
        <Select label="City" required value={place.cityId ?? ""} disabled={!place.stateId}
          placeholder={!place.stateId ? "Select state first" : cities?.length === 0 ? "No cities yet in this state" : "Select city"}
          onChange={(e) => { setPlace({ ...place, cityId: num(e.target.value) }); setL({ localityId: undefined }); }}
          options={(cities ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <Select label="Locality" required value={l.localityId ?? ""} disabled={!place.cityId} error={errors["location.localityId"]}
          placeholder={place.cityId ? "Select locality" : "Select city first"}
          onChange={(e) => { const id = num(e.target.value); setL({ localityId: id }); void pinFromAddress(false, id); }} options={(locs ?? []).map((x) => ({ value: x.id, label: x.name }))} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Sub-locality / sector / society" optional value={l.subLocality ?? ""} onChange={(e) => setL({ subLocality: e.target.value || undefined })} error={errors["location.subLocality"]} />
        <Input label="Landmark" optional value={l.landmark ?? ""} onChange={(e) => setL({ landmark: e.target.value || undefined })} placeholder="Near…" error={errors["location.landmark"]} />
      </div>
      <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
        <Input label="Complete address" required value={l.address ?? ""} onChange={(e) => setL({ address: e.target.value || undefined })} onBlur={() => void pinFromAddress()} error={errors["location.address"]} placeholder="House / flat no., building, street" />
        <Input label="PIN code" required inputMode="numeric" maxLength={6} value={l.pin ?? ""} onChange={(e) => setL({ pin: e.target.value.replace(/\D/g, "") || undefined })} onBlur={() => void pinFromAddress()} error={errors["location.pin"]} placeholder="302021" />
      </div>
      <Field label={<span className="flex items-center gap-1.5"><MapPinned className="size-4 text-brand-600" />Pin the exact location</span>} required
        error={errors["location.lat"] ?? errors["location.lng"]}
        hint={locating ? "Finding your address on the map…" : note ?? (pin ? `Pinned at ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)} — drag the pin to adjust.` : "Type the address to place the pin, or click on the map. Zoom in for accuracy.")}>
        <MapPin value={pin} centre={centre} onChange={(p) => { seq.current++; setLocating(false); setManual(true); setNote(null); setL(p); }} />
      </Field>
      {manual && l.localityId && l.address?.trim() && (
        <Button type="button" variant="secondary" size="sm" loading={locating} onClick={() => void pinFromAddress(true)}>
          <LocateFixed className="size-4" />Place pin from address
        </Button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 3. Details (LST-005, LST-006, LST-025)
export function DetailsStep({ meta, d, update, errors }: StepProps) {
  const type = meta.types.find((t) => t.id === d.basic.typeId);
  const dt = d.details;
  const set = (p: Partial<Draft["details"]>) => update((x) => ({ ...x, details: { ...x.details, ...p } }));
  const unit = meta.areaUnits.find((u) => u.id === dt.areaUnitId);
  const fields = useMemo(() => type?.fields.filter((f) => f.key !== "furnishingId") ?? [], [type]);
  const hasArea = fields.some((f) => AREA_KEYS.includes(f.key as any));
  const uc = meta.constructionStatuses.find((c) => c.code === "under_construction")?.id;

  useEffect(() => { if (hasArea && !dt.areaUnitId) set({ areaUnitId: meta.areaUnits[0]?.id }); }, [hasArea]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!type) return <p className="text-muted">Choose the property type in step 1 first.</p>;

  const options: Record<string, { id: number; name: string }[]> = { facingId: meta.facings, constructionStatusId: meta.constructionStatuses };
  const visible = fields.filter((f) => f.key !== "possessionDate" || dt.constructionStatusId === uc);
  const groups = [
    { title: "Area", keys: AREA_KEYS as string[] },
    { title: "Rooms & layout", keys: ["bedrooms", "bathrooms", "balconies", "floorNo", "totalFloors"] },
    { title: "Status & features", keys: ["constructionStatusId", "possessionDate", "availableFrom", "ageYears", "facingId", "coveredParking", "openParking"] },
  ];

  return (
    <div className="space-y-8">
      {groups.map((g) => {
        const fs = visible.filter((f) => g.keys.includes(f.key));
        if (!fs.length) return null;
        return (
          <section key={g.title} className="space-y-4 border-t border-line pt-7 first:border-0 first:pt-0">
            <div className="flex items-center justify-between gap-3">
              <SectionHeading>{g.title}</SectionHeading>
              {g.title === "Area" && hasArea && (
                <Segmented size="sm" value={dt.areaUnitId} onChange={(v) => set({ areaUnitId: v })} options={meta.areaUnits.map((u) => ({ value: u.id, label: u.shortName }))} />
              )}
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {fs.map((f) => {
                const key = f.key as keyof Draft["details"];
                const err = errors[`details.${f.key}`];
                const v = dt[key] as any;
                if (f.inputKind === "select") return (
                  <Select key={f.key} label={f.label} required={f.required} optional={!f.required} error={err} value={v ?? ""} placeholder="Select"
                    onChange={(e) => set({ [key]: num(e.target.value) } as any)} options={(options[f.key] ?? []).map((o) => ({ value: o.id, label: o.name }))} />
                );
                if (f.inputKind === "date") return (
                  <Input key={f.key} type="date" label={f.label} required={f.required || f.key === "possessionDate"} optional={!f.required && f.key !== "possessionDate"} error={err} value={v ?? ""} onChange={(e) => set({ [key]: e.target.value || undefined } as any)} />
                );
                return (
                  <Input key={f.key} type="number" inputMode={f.inputKind === "area" ? "decimal" : "numeric"} label={f.label} required={f.required} optional={!f.required}
                    error={err} hint={f.helpText ?? undefined} value={v ?? ""} min={f.key === "floorNo" ? -2 : 0} step={f.inputKind === "area" ? "any" : 1}
                    suffix={f.inputKind === "area" ? unit?.shortName : undefined}
                    onChange={(e) => set({ [key]: num(e.target.value) } as any)} />
                );
              })}
            </div>
          </section>
        );
      })}
      {errors["details.areaUnitId"] && <p className="text-[13px] text-red-600" role="alert">{errors["details.areaUnitId"]}</p>}
      <QuestionsForm meta={meta} categoryId={d.basic.categoryId} answers={d.answers} errors={errors}
        onChange={(answers) => update((x) => ({ ...x, answers }))} />
    </div>
  );
}

// ---------------------------------------------------------------- 4. Pricing (LST-007)
export function PricingStep({ meta, d, update, errors }: StepProps) {
  const pc = purposeCode(meta, d.basic.purposeId);
  const p = d.pricing;
  const set = (x: Partial<Draft["pricing"]>) => update((y) => ({ ...y, pricing: { ...y.pricing, ...x } }));
  const unit = meta.areaUnits.find((u) => u.id === d.details.areaUnitId);
  const area = d.details.builtUpArea ?? d.details.plotArea;
  const ppu = pc === "sale" ? pricePerUnit(p.salePrice, area) : null;
  const money = (label: string, key: "salePrice" | "monthlyRent" | "securityDeposit" | "maintenanceMonthly", o: { required?: boolean; hint?: string } = {}) => (
    <Input label={label} required={o.required} optional={!o.required} type="number" inputMode="numeric" prefix="₹" min={0} value={p[key] ?? ""}
      onChange={(e) => set({ [key]: num(e.target.value) })} error={errors[`pricing.${key}`]}
      hint={p[key] ? `${formatINR(p[key], { short: true })}${o.hint ? ` · ${o.hint}` : ""}` : o.hint} />
  );
  if (!pc) return <p className="text-muted">Choose sale, rent or lease in step 1 first.</p>;

  return (
    <div className="space-y-7">
      <div className="grid gap-5 sm:grid-cols-2">
        {pc === "sale" && (
          <div className="space-y-2">
            {money("Expected price", "salePrice", { required: true })}
            {ppu && unit && <p className="inline-flex rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-800">{formatINR(ppu, { short: false })} per {unit.shortName}</p>}
          </div>
        )}
        {pc !== "sale" && money(pc === "rent" ? "Monthly rent" : "Monthly lease rent", "monthlyRent", { required: true })}
        {pc !== "sale" && money("Security deposit", "securityDeposit", { required: true, hint: "Enter 0 if none" })}
        {money("Maintenance per month", "maintenanceMonthly")}
      </div>
      {pc === "lease" && (
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Lease period" required type="number" suffix="months" min={1} value={p.leasePeriodMonths ?? ""} onChange={(e) => set({ leasePeriodMonths: num(e.target.value) })} error={errors["pricing.leasePeriodMonths"]} />
          <Input label="Lock-in period" optional type="number" suffix="months" min={0} value={p.lockInMonths ?? ""} onChange={(e) => set({ lockInMonths: num(e.target.value) })} error={errors["pricing.lockInMonths"]} hint="Cannot exceed the lease period" />
        </div>
      )}
      <div className="flex flex-col gap-3 rounded-2xl bg-canvas/70 p-4 sm:flex-row sm:gap-8">
        <Checkbox checked={p.negotiable === true} onChange={(v) => set({ negotiable: v || undefined })} label="Price is negotiable" />
        {pc !== "sale" && <Checkbox checked={p.maintenanceIncluded === true} onChange={(v) => set({ maintenanceIncluded: v || undefined })} label="Maintenance included in rent" />}
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div><h3 className="font-semibold">Additional charges</h3><p className="text-sm text-muted">Parking, club membership, transfer fees… (optional)</p></div>
          {p.charges.length < 10 && <button type="button" onClick={() => set({ charges: [...p.charges, { name: "", amount: undefined as any, frequencyId: meta.chargeFrequencies[0].id }] })}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"><Plus className="size-4" />Add charge</button>}
        </div>
        {p.charges.map((c, i) => (
          <div key={i} className="grid items-start gap-3 rounded-2xl border border-line p-3 sm:grid-cols-[1fr_10rem_10rem_auto]">
            <Input aria-label="Charge name" placeholder="Name" value={c.name} onChange={(e) => set({ charges: p.charges.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} error={errors[`pricing.charges.${i}.name`]} />
            <Input aria-label="Amount" type="number" prefix="₹" placeholder="Amount" value={c.amount ?? ""} onChange={(e) => set({ charges: p.charges.map((x, j) => (j === i ? { ...x, amount: num(e.target.value) as number } : x)) })} error={errors[`pricing.charges.${i}.amount`]} />
            <Select aria-label="Frequency" value={c.frequencyId} onChange={(e) => set({ charges: p.charges.map((x, j) => (j === i ? { ...x, frequencyId: Number(e.target.value) } : x)) })} options={meta.chargeFrequencies.map((f) => ({ value: f.id, label: f.name }))} />
            <button type="button" onClick={() => set({ charges: p.charges.filter((_, j) => j !== i) })} className="grid size-11 place-items-center rounded-xl text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove charge"><Trash2 className="size-4" /></button>
          </div>
        ))}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- 5. Amenities (LST-008)
export function AmenitiesStep({ meta, d, update }: StepProps) {
  const cat = d.basic.categoryId;
  const sel = new Set(d.amenityIds);
  const toggle = (id: number) => update((x) => ({ ...x, amenityIds: sel.has(id) ? x.amenityIds.filter((a) => a !== id) : [...x.amenityIds, id] }));
  const groups = meta.amenityGroups.map((g) => ({ ...g, amenities: g.amenities.filter((a) => !cat || a.categoryIds.includes(cat)) })).filter((g) => g.amenities.length);
  return (
    <div className="space-y-7">
      <p className="text-sm text-muted">Select everything the property offers. {sel.size > 0 && <b className="text-ink">{sel.size} selected.</b>}</p>
      {groups.map((g) => (
        <section key={g.id}>
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">{g.name}</h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {g.amenities.map((a) => {
              const on = sel.has(a.id);
              return (
                <button key={a.id} type="button" onClick={() => toggle(a.id)} aria-pressed={on}
                  className={cn("relative flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left text-sm font-medium transition", on ? "border-brand-600 bg-brand-50 text-brand-900" : "border-line bg-white text-ink-soft hover:border-brand-200")}>
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", on ? "bg-brand-700 text-white" : "bg-canvas text-muted")}>
                    {a.icon ? <DynamicIcon name={a.icon as IconName} className="size-4" /> : <Check className="size-4" />}
                  </span>
                  <span className="leading-tight">{a.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
