"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Eye, Loader2, RefreshCw, Rocket, Save } from "lucide-react";
import { WIZARD_STEPS, formatINR, stepOf, type StepKey } from "@re/shared";
import { Alert, Button, Spinner, StatusBadge, cn, useToast } from "../ui";
import { Thumb } from "../PropertyCard";
import { api, ApiError, type FieldError } from "@/lib/api";
import { useMeta } from "@/lib/hooks";
import { useCanEdit, useSession } from "@/lib/session";
import type { ListingDetail, ListingDocument, ListingImage, ListingVideo, NeedsReview, Review, Status } from "@/lib/types";
import { ReviewNotice, submitWithReview, useReviewConfirm } from "../ReviewDialog";
import { allErrors, applicable, byField, emptyDraft, errorsFor, purposeCode, type Draft } from "./model";
import { AmenitiesStep, BasicStep, DetailsStep, LocationStep, PricingStep } from "./steps";
import { MediaStep } from "./MediaStep";
import { ReviewStep } from "./ReviewStep";

export interface Place { stateId?: number; cityId?: number }

export function Wizard({ listingId }: { listingId?: number }) {
  const meta = useMeta();
  const { user } = useSession();
  const canEdit = useCanEdit();   // AUTH-011
  const router = useRouter();
  const toast = useToast();
  const [id, setId] = useState<number | undefined>(listingId);
  const [ref, setRef] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("draft");
  const [d, setD] = useState<Draft | null>(listingId ? null : emptyDraft());
  const [place, setPlace] = useState<Place>({});
  const [images, setImages] = useState<ListingImage[]>([]);
  const [docs, setDocs] = useState<ListingDocument[]>([]);
  const [video, setVideo] = useState<ListingVideo | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [ask, askNode] = useReviewConfirm();
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(listingId ? WIZARD_STEPS.length - 1 : 0);
  const [shown, setShown] = useState<FieldError[]>([]);       // errors currently shown on fields
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState<"" | "draft" | "auto" | "publish">("");
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async (lid: number) => {
    try {
      const l = await api<ListingDetail>(`/listings/${lid}`);
      setD({ ...emptyDraft(), ...l.data, pricing: { ...l.data.pricing, charges: l.data.pricing.charges ?? [] } });
      setRef(l.ref); setStatus(l.status); setImages(l.images); setDocs(l.documents); setVideo(l.video); setReview(l.review);
      setPlace({ stateId: l.place?.stateId, cityId: l.place?.cityId });
    } catch (e) { if (e instanceof ApiError && e.status === 404) setNotFound(true); }
  }, []);
  useEffect(() => { if (listingId) load(listingId); }, [listingId, load]);

  /** LST-019/020: fresh check results, video state and status (a flagged upload can send a live listing to review). */
  const refresh = useCallback(async () => {
    if (!id) return;
    const l = await api<ListingDetail>(`/listings/${id}`).catch(() => null);
    if (!l) return;
    setImages((x) => x.map((i) => { const n = l.images.find((y) => y.id === i.id); return n ? { ...i, aiStatus: n.aiStatus, aiReason: n.aiReason } : i; }));
    setVideo(l.video); setStatus(l.status); setReview(l.review);
  }, [id]);
  const checking = images.some((i) => i.aiStatus === "pending") || video?.status === "processing" || video?.aiStatus === "pending";
  useEffect(() => {
    if (!checking) return;
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [checking, refresh]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const errs = useMemo(() => (meta && d ? allErrors(meta, d, user.role, images) : []), [meta, d, user.role, images]);
  const stepKey = WIZARD_STEPS[step].key as StepKey;

  if (!canEdit) return <Alert tone="warn" title="Adding and editing properties is turned off">Your account needs to be approved first.</Alert>;
  if (notFound) return <Alert tone="error" title="Listing not found">It may have been deleted, or it belongs to another account.</Alert>;
  if (!meta || !d) return <div className="grid h-96 place-items-center"><Spinner className="size-7" /></div>;

  const update = (fn: (x: Draft) => Draft) => { setD((x) => fn(x!)); setDirty(true); };
  const fieldErrs = byField(shown);

  /** Saves the draft (create or update). Returns the id, or null if the server refused. */
  async function save(kind: "draft" | "auto" | "publish"): Promise<number | null> {
    setSaving(kind); setBanner(null);
    try {
      let lid = id;
      if (!lid) {
        const r = await api<{ id: number; ref: string }>("/listings", { body: applicable(meta!, d!) });
        lid = r.id; setId(r.id); setRef(r.ref);
        window.history.replaceState(null, "", `/properties/${r.id}/edit`);
      } else {
        try { await api(`/listings/${lid}`, { method: "PUT", body: applicable(meta!, d!) }); }
        catch (e) {
          // MNG-004: an edit that moves a live listing onto another listing's address goes to review after the user confirms
          const nr = e instanceof ApiError && e.status === 409 ? (e.data?.needsReview as NeedsReview | undefined) : undefined;
          if (!nr) throw e;
          if (!(await ask(nr))) return null;
          await api(`/listings/${lid}?confirm=1`, { method: "PUT", body: applicable(meta!, d!) });
          setDirty(false); toast("Saved and sent for review. It goes live again once approved.");
          await load(lid);
          return lid;
        }
      }
      setDirty(false); setSavedAt(new Date());
      if (kind === "draft") toast(status === "draft" ? "Draft saved" : "Changes saved");
      return lid;
    } catch (e) {
      if (e instanceof ApiError && e.errors.length) {
        setShown(e.errors);
        setBanner(e.message === "validation" || e.errors.length ? e.message : null);
        const first = e.errors[0];
        const si = WIZARD_STEPS.findIndex((s) => s.key === (first.step && first.step !== "review" ? first.step : stepOf(first.field)));
        if (si >= 0) setStep(si);
      } else toast(e instanceof Error ? e.message : "Could not save", "error");
      return null;
    } finally { setSaving(""); }
  }

  async function next() {
    const mine = errorsFor(errs, stepKey).filter((e) => e.field !== "images" || stepKey === "media");
    if (mine.length) { setShown(mine); setBanner(null); scrollToError(); return; }
    setShown([]);
    const lid = await save("auto");
    if (!lid) return;
    const n = Math.min(step + 1, WIZARD_STEPS.length - 1);
    setStep(n); setReached((r) => Math.max(r, n)); window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function publish() {
    const lid = await save("publish");
    if (!lid) return;
    setSaving("publish");
    try {
      const done = await submitWithReview((confirm) => api<{ status: Status; needsReview?: NeedsReview }>(`/listings/${lid}/publish`, { body: { confirm } }), ask);
      if (!done) { setSaving(""); return; }
      setDirty(false);
      if (done === "in_review") { toast("Sent for review. It goes live once approved."); router.push(`/properties/${lid}`); return; }
      toast("Your listing is live");
      router.push(`/properties/${lid}?published=1`);
    } catch (e) {
      if (e instanceof ApiError && e.errors.length) { setShown(e.errors); setBanner("A few things are still missing."); }
      else toast(e instanceof Error ? e.message : "Could not publish", "error");
      setSaving("");
    }
  }

  async function preview() { const lid = dirty || !id ? await save("auto") : id; if (lid) window.open(`/properties/${lid}`, "_blank"); }

  const goto = (i: number) => { if (i <= reached) { setStep(i); setShown([]); window.scrollTo({ top: 0, behavior: "smooth" }); } };
  const type = meta.types.find((t) => t.id === d.basic.typeId);
  const pc = purposeCode(meta, d.basic.purposeId);
  const price = pc === "sale" ? d.pricing.salePrice : d.pricing.monthlyRent;
  const complete = WIZARD_STEPS.filter((s, i) => s.key !== "review" && i < reached + (id ? 1 : 0) && errorsFor(errs, s.key).length === 0).length;
  const cover = images.find((i) => i.isCover) ?? images[0];
  const props = { meta, d, update, errors: fieldErrs, role: user.role };

  return (
    <div className="animate-fade-up">
      {askNode}
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-muted">{id ? <>Editing <span className="font-mono">{ref}</span></> : "New listing"}</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{d.basic.title || (id ? "Untitled draft" : "Add a property")}</h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          {saving === "auto" ? <><Loader2 className="size-3.5 animate-spin" />Saving…</> : savedAt ? <><Check className="size-3.5 text-brand-600" />Saved {savedAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</> : null}
          {id && <StatusBadge status={status} />}
        </div>
      </div>

      {/* Stepper: full labels on desktop, compact on phones */}
      <nav aria-label="Steps" className="card mb-6 p-3 sm:p-4">
        <div className="flex items-center justify-between sm:hidden">
          <p className="text-sm font-semibold">Step {step + 1} of {WIZARD_STEPS.length} · {WIZARD_STEPS[step].title}</p>
          <span className="text-xs text-muted">{complete}/6 complete</span>
        </div>
        <div className="mt-3 flex gap-1 sm:hidden">{WIZARD_STEPS.map((s, i) => <button key={s.key} onClick={() => goto(i)} aria-label={s.title} className={cn("h-1.5 flex-1 rounded-full", i < step ? "bg-brand-600" : i === step ? "bg-sand-400" : "bg-line")} />)}</div>
        <ol className="hidden items-center sm:flex">
          {WIZARD_STEPS.map((s, i) => {
            const done = i < step || (i <= reached && i !== step && errorsFor(errs, s.key).length === 0 && s.key !== "review");
            const has = i <= reached && i !== step && errorsFor(errs, s.key).length > 0 && s.key !== "review";
            return (
              <li key={s.key} className="flex flex-1 items-center last:flex-none">
                <button onClick={() => goto(i)} disabled={i > reached} className="group flex items-center gap-2.5 disabled:cursor-not-allowed" aria-current={i === step ? "step" : undefined}>
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold transition",
                    i === step ? "bg-brand-700 text-white ring-4 ring-brand-100" : done ? "bg-brand-600 text-white" : has ? "bg-amber-100 text-amber-800 ring-1 ring-amber-300" : "bg-canvas text-muted ring-1 ring-line")}>
                    {done && i !== step ? <Check className="size-4" /> : i + 1}
                  </span>
                  <span className={cn("hidden text-[13px] font-medium xl:block", i === step ? "text-ink" : "text-muted group-enabled:group-hover:text-ink")}>{s.title}</span>
                </button>
                {i < WIZARD_STEPS.length - 1 && <span className={cn("mx-2 h-px flex-1", i < step ? "bg-brand-400" : "bg-line")} />}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0 space-y-5">
          <ReviewNotice status={status} review={review} />
          {banner && <Alert tone="error" title={banner}>Fix the highlighted fields{shown.length > 1 ? ` (${shown.length})` : ""}.</Alert>}
          <section className="card p-5 sm:p-7">
            <h2 className="text-xl font-semibold">{WIZARD_STEPS[step].title}</h2>
            <div className="mt-6">
              {stepKey === "basic" && <BasicStep {...props} />}
              {stepKey === "location" && <LocationStep {...props} place={place} setPlace={(p) => { setPlace(p); }} />}
              {stepKey === "details" && <DetailsStep {...props} />}
              {stepKey === "pricing" && <PricingStep {...props} />}
              {stepKey === "amenities" && <AmenitiesStep {...props} />}
              {stepKey === "media" && id && <MediaStep {...props} listingId={id} images={images} setImages={setImages} docs={docs} setDocs={setDocs} status={status} video={video} setVideo={setVideo} refresh={refresh} />}
              {stepKey === "review" && <ReviewStep {...props} errs={errs} images={images} video={video} status={status} goto={(k) => goto(WIZARD_STEPS.findIndex((s) => s.key === k))} />}
            </div>
          </section>

          {/* Footer actions */}
          <div className="sticky bottom-20 z-20 flex items-center gap-2 rounded-2xl border border-line bg-white/95 p-3 shadow-lift backdrop-blur lg:bottom-4">
            <Button variant="ghost" onClick={() => goto(step - 1)} disabled={step === 0 || !!saving}><ArrowLeft className="size-4" /><span className="hidden sm:inline">Back</span></Button>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="secondary" onClick={() => save("draft")} loading={saving === "draft"} disabled={!!saving}><Save className="size-4" /><span className="hidden sm:inline">{status === "draft" ? "Save draft" : "Save changes"}</span></Button>
              {stepKey === "review" ? (
                <>
                  <Button variant="secondary" onClick={preview} disabled={!!saving}><Eye className="size-4" /><span className="hidden sm:inline">Preview</span></Button>
                  {status === "changes_needed" ? <Button onClick={publish} loading={saving === "publish"} disabled={!!saving}><RefreshCw className="size-4" />Submit again</Button>
                    : status !== "active" && status !== "in_review" && <Button onClick={publish} loading={saving === "publish"} disabled={!!saving}><Rocket className="size-4" />Publish</Button>}
                </>
              ) : (
                <Button onClick={next} loading={saving === "auto"} disabled={!!saving}>Next<ArrowRight className="size-4" /></Button>
              )}
            </div>
          </div>
        </div>

        {/* Sticky summary */}
        <aside className="hidden lg:block">
          <div className="card sticky top-6 overflow-hidden">
            <Thumb id={cover?.id ?? null} className="aspect-[4/3] w-full" />
            <div className="space-y-3 p-5">
              <div>
                <p className="font-display text-xl font-bold text-brand-800">{price ? `${formatINR(price)}${pc === "sale" ? "" : " /month"}` : "—"}</p>
                <p className="mt-0.5 line-clamp-2 text-sm font-semibold">{d.basic.title || "Untitled"}</p>
                <p className="text-xs text-muted">{[type?.name, pc && { sale: "For sale", rent: "For rent", lease: "For lease" }[pc]].filter(Boolean).join(" · ") || "Type not chosen"}</p>
              </div>
              <div>
                <div className="flex justify-between text-xs font-medium text-muted"><span>Completeness</span><span>{complete}/6</span></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-linear-to-r from-brand-500 to-brand-700 transition-all" style={{ width: `${(complete / 6) * 100}%` }} /></div>
              </div>
              <ul className="space-y-1.5 text-[13px]">
                {WIZARD_STEPS.slice(0, 6).map((s, i) => {
                  const ok = i < reached + (id ? 1 : 0) && errorsFor(errs, s.key).length === 0;
                  return <li key={s.key} className="flex items-center gap-2"><span className={cn("grid size-4 place-items-center rounded-full", ok ? "bg-brand-600 text-white" : "bg-line")}>{ok && <Check className="size-2.5" />}</span><button onClick={() => goto(i)} disabled={i > reached} className={cn("text-left", ok ? "text-ink-soft" : "text-muted", "enabled:hover:underline")}>{s.title}</button></li>;
                })}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function scrollToError() { setTimeout(() => document.querySelector("[aria-invalid=true],[role=alert]")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); }
