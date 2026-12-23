"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BedDouble, CheckCircle2, Eye, ImageOff, MapPin, MoreHorizontal, Pause, Pencil, Play, Ruler, Trash2 } from "lucide-react";
import { formatINR } from "@re/shared";
import { StatusBadge, cn, useToast } from "./ui";
import { api, ApiError, imageUrl } from "@/lib/api";
import type { Card, NeedsReview, Status } from "@/lib/types";
import { ReasonsLine, submitWithReview } from "./ReviewDialog";
import { DuplicateTag } from "./Compare";
import { useCanEdit } from "@/lib/session";

export const PURPOSE_LABEL: Record<string, string> = { sale: "For sale", rent: "For rent", lease: "For lease" };
export const priceText = (c: Pick<Card, "price" | "purpose">) =>
  c.price ? `${formatINR(c.price)}${c.purpose === "sale" ? "" : " /month"}` : "Price not set";

/** Activate / deactivate / sold / rented / delete (MNG-003). Returns a list of available actions. */
export function useListingActions(onChanged: () => void, confirm: (o: { title: string; body?: React.ReactNode; confirmLabel?: string; danger?: boolean }) => Promise<boolean>,
  ask: (nr: NeedsReview) => Promise<boolean>) {
  const toast = useToast();
  const canEdit = useCanEdit();   // AUTH-011: a not-approved account can only view
  async function setStatus(c: Pick<Card, "id">, status: string, okText: string) {
    try {
      // Activating runs the publish checks again; flagged → the user confirms and it goes to In review (MNG-003)
      const done = await submitWithReview((confirm) => api<{ status: Status; needsReview?: NeedsReview }>(`/listings/${c.id}/status`, { body: { status, confirm } }), ask);
      if (!done) return;
      toast(done === "in_review" ? "Sent for review. It goes live once approved." : okText); onChanged();
    }
    catch (e) {
      if (e instanceof ApiError && e.errors.length) toast(`Can’t activate yet: ${e.errors.length} item${e.errors.length > 1 ? "s" : ""} to complete. Open Edit to fix.`, "error");
      else toast(e instanceof Error ? e.message : "Something went wrong", "error");
    }
  }
  async function remove(c: Pick<Card, "id" | "title" | "ref">) {
    const ok = await confirm({ title: "Delete this listing?", danger: true, confirmLabel: "Delete permanently",
      body: <>“{c.title || c.ref}” and all its photos and documents will be removed. This cannot be undone.</> });
    if (!ok) return;
    try { await api(`/listings/${c.id}`, { method: "DELETE" }); toast("Listing deleted"); onChanged(); }
    catch (e) { toast(e instanceof Error ? e.message : "Could not delete", "error"); }
  }
  return (c: Pick<Card, "id" | "title" | "ref" | "status" | "purpose">) => {
    const a: { label: string; icon: any; run: () => void; danger?: boolean; href?: string }[] = [
      { label: "View", icon: Eye, href: `/properties/${c.id}`, run: () => {} },
    ];
    if (!canEdit) return a;
    a.push(
      { label: "Edit", icon: Pencil, href: `/properties/${c.id}/edit`, run: () => {} },
    );
    if (c.status === "active") {
      a.push({ label: "Deactivate", icon: Pause, run: () => setStatus(c, "inactive", "Listing deactivated") });
      a.push(c.purpose === "sale"
        ? { label: "Mark as sold", icon: CheckCircle2, run: () => setStatus(c, "sold", "Marked as sold") }
        : { label: "Mark as rented", icon: CheckCircle2, run: () => setStatus(c, "rented", "Marked as rented") });
    } else if (c.status !== "draft" && c.status !== "in_review" && c.status !== "changes_needed") a.push({ label: "Activate", icon: Play, run: () => setStatus(c, "active", "Listing is active again") });
    a.push({ label: "Delete", icon: Trash2, danger: true, run: () => remove(c) });
    return a;
  };
}

export function ActionMenu({ actions, className }: { actions: ReturnType<ReturnType<typeof useListingActions>>; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className={cn(className?.includes("absolute") ? "" : "relative", className)}>
      <button onClick={(e) => { e.preventDefault(); setOpen((o) => !o); }} aria-label="Actions" aria-haspopup="menu" aria-expanded={open}
        className="grid size-9 place-items-center rounded-xl bg-white/95 text-ink-soft shadow-soft ring-1 ring-line backdrop-blur transition hover:text-ink">
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-20 w-48 animate-fade-up overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-lift">
          {actions.map((a) => {
            const cls = cn("flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition", a.danger ? "text-red-600 hover:bg-red-50" : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink");
            return a.href
              ? <Link key={a.label} role="menuitem" href={a.href} className={cls}><a.icon className="size-4" />{a.label}</Link>
              : <button key={a.label} role="menuitem" className={cls} onClick={(e) => { e.preventDefault(); setOpen(false); a.run(); }}><a.icon className="size-4" />{a.label}</button>;
          })}
        </div>
      )}
    </div>
  );
}

export function Thumb({ id, className, alt = "" }: { id: number | null; className?: string; alt?: string }) {
  return id
    ? <img src={imageUrl(id, true)} alt={alt} loading="lazy" className={cn("object-cover", className)} />
    : <div className={cn("grid place-items-center bg-linear-to-br from-brand-50 to-sand-50 text-brand-300", className)}><ImageOff className="size-6" /></div>;
}

export function PropertyCard({ c, actions }: { c: Card; actions: ReturnType<ReturnType<typeof useListingActions>> }) {
  return (
    <article className="group card relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
      <Link href={`/properties/${c.id}`} className="block">
        <div className="relative aspect-[4/3] overflow-hidden">
          <Thumb id={c.coverImageId} className="size-full transition duration-500 group-hover:scale-[1.03]" />
          <div className="absolute left-3 top-3 flex gap-1.5"><StatusBadge status={c.status} className="bg-white/95 backdrop-blur" /></div>
          {c.purpose && <span className="absolute bottom-3 left-3 rounded-lg bg-brand-950/75 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur">{PURPOSE_LABEL[c.purpose]}</span>}
        </div>
        <div className="p-4">
          <p className="font-display text-lg font-bold text-brand-800">{priceText(c)}</p>
          <h3 className="mt-0.5 line-clamp-1 text-[15px] font-semibold">{c.title || "Untitled draft"}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted"><MapPin className="size-3.5 shrink-0" /><span className="truncate">{[c.localityName, c.cityName].filter(Boolean).join(", ") || "Location not set"}</span></p>
          <ReasonsLine status={c.status} reasons={c.reviewReasons} className="mt-1.5" />
          {c.possibleDuplicate && <DuplicateTag className="mt-1.5" />}
          <div className="mt-3 flex items-center gap-3 whitespace-nowrap border-t border-line pt-3 text-xs text-muted">
            {c.typeName && <span className="min-w-0 truncate font-medium text-ink-soft">{c.typeName}</span>}
            {c.bedrooms != null && <span className="flex items-center gap-1"><BedDouble className="size-3.5" />{c.bedrooms} bed</span>}
            {c.area != null && <span className="flex items-center gap-1"><Ruler className="size-3.5" />{c.area.toLocaleString("en-IN", { maximumFractionDigits: 2 })} {c.areaUnit}</span>}
            <span className="ml-auto hidden font-mono text-[11px] sm:inline">{c.ref}</span>
          </div>
        </div>
      </Link>
      <ActionMenu actions={actions} className="absolute right-3 top-3" />
    </article>
  );
}
