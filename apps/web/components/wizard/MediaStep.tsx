"use client";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, FileText, GripVertical, ImagePlus, Loader2, Star, Trash2, Upload, Video } from "lucide-react";
import { DOCUMENT_MIME, IMAGE_MIME, MAX_DOCUMENTS, MAX_FILE_BYTES, MAX_IMAGES } from "@re/shared";
import { Alert, Button, Input, Select, Textarea, cn, useConfirm, useToast } from "../ui";
import { api, ApiError, documentUrl, imageUrl, posterUrl, videoUrl } from "@/lib/api";
import type { ListingDocument, ListingImage, ListingVideo, Status } from "@/lib/types";
import { AiFlag } from "../ReviewDialog";
import { MIN_IMAGES } from "./model";
import type { StepProps } from "./steps";

// LST-019 (same limits as the API)
const VIDEO_MIME = ["video/mp4", "video/quicktime", "video/webm"];
const VIDEO_MAX_BYTES = 100 * 1024 * 1024;

export function MediaStep({ meta, d, update, errors, listingId, images, setImages, docs, setDocs, status, video, setVideo, refresh }: StepProps & {
  listingId: number; images: ListingImage[]; setImages: (f: (x: ListingImage[]) => ListingImage[]) => void;
  docs: ListingDocument[]; setDocs: (f: (x: ListingDocument[]) => ListingDocument[]) => void; status: Status;
  video: ListingVideo | null; setVideo: (v: ListingVideo | null) => void; refresh: () => Promise<void>;
}) {
  const toast = useToast();
  const [confirm, confirmNode] = useConfirm();
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [over, setOver] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [docType, setDocType] = useState<number | "">("");
  const [docBusy, setDocBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  const g = d.legal;
  const setG = (p: Partial<Draft["legal"]>) => update((x) => ({ ...x, legal: { ...x.legal, ...p } }));
  type Draft = StepProps["d"];

  async function uploadFiles(list: FileList | File[]) {
    const files = Array.from(list);
    const room = MAX_IMAGES - images.length;
    if (files.length > room) toast(`Only ${room} more photo${room === 1 ? "" : "s"} can be added (limit ${MAX_IMAGES}).`, "error");
    const ok = files.slice(0, Math.max(room, 0)).filter((f) => {
      if (!IMAGE_MIME.includes(f.type)) { toast(`${f.name}: photos must be JPEG, PNG or WebP`, "error"); return false; }
      if (f.size > MAX_FILE_BYTES) { toast(`${f.name}: each file must be 10 MB or less`, "error"); return false; }
      return true;
    });
    if (!ok.length) return;
    setUploading({ done: 0, total: ok.length });
    for (const [i, f] of ok.entries()) {
      const form = new FormData(); form.append("file", f);
      try {
        const img = await api<ListingImage>(`/listings/${listingId}/images`, { form });
        setImages((x) => [...x, img]);
      } catch (e) { toast(`${f.name}: ${e instanceof Error ? e.message : "upload failed"}`, "error"); }
      setUploading({ done: i + 1, total: ok.length });
    }
    setUploading(null);
  }

  async function setCover(id: number) {
    await api(`/listings/${listingId}/images/${id}/cover`, { method: "PUT", body: {} });
    setImages((x) => x.map((i) => ({ ...i, isCover: i.id === id })));
  }
  async function remove(img: ListingImage) {
    if (!(await confirm({ title: "Remove this photo?", danger: true, confirmLabel: "Remove" }))) return;
    try {
      await api(`/listings/${listingId}/images/${img.id}`, { method: "DELETE" });
      setImages((x) => {
        const rest = x.filter((i) => i.id !== img.id);
        return img.isCover && rest.length ? rest.map((i, k) => ({ ...i, isCover: k === 0 })) : rest;
      });
    } catch (e) { toast(e instanceof Error ? e.message : "Could not remove", "error"); }
  }
  async function reorder(next: ListingImage[]) {
    const prev = images;
    setImages(() => next);
    try { await api(`/listings/${listingId}/images/order`, { method: "PUT", body: { ids: next.map((i) => i.id) } }); }
    catch { setImages(() => prev); toast("Could not save the new order", "error"); }
  }
  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const n = [...images]; const [x] = n.splice(from, 1); n.splice(to, 0, x); reorder(n);
  };

  async function uploadVideo(f: File) {
    if (!VIDEO_MIME.includes(f.type)) { toast("Videos must be MP4, MOV or WebM", "error"); return; }
    if (f.size > VIDEO_MAX_BYTES) { toast("Each video must be 100 MB or less", "error"); return; }
    setVideoBusy(true);
    const form = new FormData(); form.append("file", f);
    try { await api(`/listings/${listingId}/video`, { form }); await refresh(); }
    catch (e) { toast(e instanceof Error ? e.message : "Upload failed", "error"); }
    finally { setVideoBusy(false); if (videoRef.current) videoRef.current.value = ""; }
  }
  async function removeVideo() {
    if (!(await confirm({ title: "Remove the video?", danger: true, confirmLabel: "Remove" }))) return;
    try { await api(`/listings/${listingId}/video`, { method: "DELETE" }); setVideo(null); }
    catch (e) { toast(e instanceof Error ? e.message : "Could not remove", "error"); }
  }

  async function uploadDoc(f: File) {
    if (!docType) { toast("Choose the document type first", "error"); return; }
    if (!DOCUMENT_MIME.includes(f.type)) { toast("Documents must be PDF, JPEG or PNG", "error"); return; }
    if (f.size > MAX_FILE_BYTES) { toast("Each file must be 10 MB or less", "error"); return; }
    setDocBusy(true);
    const form = new FormData(); form.append("file", f);
    try {
      const doc = await api<Omit<ListingDocument, "typeName">>(`/listings/${listingId}/documents?typeId=${docType}`, { form });
      setDocs((x) => [...x, { ...doc, typeName: meta.documentTypes.find((t) => t.id === doc.documentTypeId)?.name ?? "" }]);
      setDocType("");
      toast("Document added");
    } catch (e) { toast(e instanceof ApiError ? e.message : "Upload failed", "error"); }
    finally { setDocBusy(false); if (docRef.current) docRef.current.value = ""; }
  }
  async function removeDoc(doc: ListingDocument) {
    if (!(await confirm({ title: "Remove this document?", danger: true, confirmLabel: "Remove", body: doc.originalName }))) return;
    await api(`/listings/${listingId}/documents/${doc.id}`, { method: "DELETE" });
    setDocs((x) => x.filter((y) => y.id !== doc.id));
  }

  return (
    <div className="space-y-10">
      {confirmNode}
      {/* Photos */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h3 className="font-semibold">Photos</h3><p className="text-sm text-muted">At least {MIN_IMAGES}, up to {MAX_IMAGES}. JPEG, PNG or WebP, 10 MB each. Location data is removed automatically.</p></div>
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", images.length >= MIN_IMAGES ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>{images.length}/{MAX_IMAGES}</span>
        </div>
        {errors.images && <Alert tone="warn">{errors.images}</Alert>}
        {status === "active" && images.length <= MIN_IMAGES && <p className="text-[13px] text-muted">An active listing keeps at least {MIN_IMAGES} photos — add a new one before removing.</p>}

        <div onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); uploadFiles(e.dataTransfer.files); } }}
          className={cn("flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition", over ? "border-brand-500 bg-brand-50" : "border-line bg-canvas/40")}>
          <div className="grid size-12 place-items-center rounded-2xl bg-white text-brand-700 shadow-soft"><ImagePlus className="size-5" /></div>
          <p className="mt-3 text-sm font-semibold">Drag photos here, or</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => fileRef.current?.click()} disabled={!!uploading || images.length >= MAX_IMAGES}><Upload className="size-4" />Choose photos</Button>
          <input ref={fileRef} type="file" accept={IMAGE_MIME.join(",")} multiple hidden onChange={(e) => { if (e.target.files) uploadFiles(e.target.files); e.target.value = ""; }} />
          {uploading && (
            <div className="mt-4 w-full max-w-xs">
              <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full bg-brand-600 transition-all" style={{ width: `${(uploading.done / uploading.total) * 100}%` }} /></div>
              <p className="mt-1.5 text-xs text-muted">Uploading {uploading.done + 1 > uploading.total ? uploading.total : uploading.done + 1} of {uploading.total}…</p>
            </div>
          )}
        </div>

        {images.length > 0 && (
          <ul className="grid grid-cols-2 items-start gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {images.map((img, i) => (
              <li key={img.id} draggable onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)}
                onDragOver={(e) => { if (drag !== null) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); }}
                className={cn("group relative overflow-hidden rounded-2xl bg-canvas ring-1 ring-line transition", drag === i && "opacity-40", img.isCover && "ring-2 ring-sand-400")}>
                <div className="relative">
                <img src={imageUrl(img.id, true)} alt={`Photo ${i + 1}`} className="aspect-[4/3] w-full object-cover" />
                <span className="absolute left-2 top-2 hidden cursor-grab rounded-lg bg-white/90 p-1 text-muted shadow-soft sm:block"><GripVertical className="size-4" /></span>
                {img.isCover
                  ? <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-sand-400 px-2 py-1 text-[11px] font-bold text-brand-950"><Star className="size-3 fill-current" />Cover</span>
                  : <button onClick={() => setCover(img.id)} className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-[11px] font-semibold text-ink-soft shadow-soft hover:text-ink"><Star className="size-3" />Make cover</button>}
                <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
                  <div className="flex gap-1">
                    <button onClick={() => move(i, i - 1)} disabled={i === 0} className="grid size-8 place-items-center rounded-lg bg-white/95 text-ink-soft shadow-soft disabled:opacity-40" aria-label="Move earlier"><ArrowLeft className="size-3.5" /></button>
                    <button onClick={() => move(i, i + 1)} disabled={i === images.length - 1} className="grid size-8 place-items-center rounded-lg bg-white/95 text-ink-soft shadow-soft disabled:opacity-40" aria-label="Move later"><ArrowRight className="size-3.5" /></button>
                  </div>
                  <button onClick={() => remove(img)} className="grid size-8 place-items-center rounded-lg bg-white/95 text-red-600 shadow-soft hover:bg-red-50" aria-label="Remove photo"><Trash2 className="size-3.5" /></button>
                </div>
                </div>
                <AiFlag status={img.aiStatus} reason={img.aiReason} className={cn("px-3 py-2", img.aiStatus !== "pending" && "bg-orange-50")} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Video (LST-019, optional) */}
      <section className="space-y-4">
        <div><h3 className="font-semibold">Video <span className="text-sm font-normal text-muted">(optional)</span></h3><p className="text-sm text-muted">One MP4, MOV or WebM video, up to 2 minutes and 100 MB. Location data is removed automatically.</p></div>
        {video ? (
          <div className="max-w-xl rounded-2xl border border-line p-3">
            {video.status === "ready"
              ? <video controls preload="none" poster={posterUrl(video.id)} src={videoUrl(video.id)} className="aspect-video w-full rounded-xl bg-brand-950" />
              : video.status === "processing"
                ? <div className="grid aspect-video place-items-center rounded-xl bg-canvas text-sm text-muted"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />Processing…</span></div>
                : <Alert tone="error">{video.error ?? "The video could not be processed."} Remove it and upload it again.</Alert>}
            <div className="mt-3 flex items-start justify-between gap-3">
              {video.status === "ready" ? <AiFlag status={video.aiStatus} reason={video.aiReason} /> : <span />}
              <Button variant="secondary" size="sm" onClick={removeVideo}><Trash2 className="size-4" />Remove video</Button>
            </div>
          </div>
        ) : (
          <>
            <Button variant="secondary" onClick={() => videoRef.current?.click()} loading={videoBusy}><Video className="size-4" />{videoBusy ? "Uploading…" : "Upload video"}</Button>
            <input ref={videoRef} type="file" accept={VIDEO_MIME.join(",")} hidden onChange={(e) => e.target.files?.[0] && uploadVideo(e.target.files[0])} />
          </>
        )}
      </section>

      {/* Documents (private) */}
      <section className="space-y-4">
        <div><h3 className="font-semibold">Documents <span className="text-sm font-normal text-muted">(optional, private to you)</span></h3><p className="text-sm text-muted">Sale deed, tax receipts, approvals… PDF, JPEG or PNG, up to {MAX_DOCUMENTS}.</p></div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Select aria-label="Document type" className="sm:w-72" value={docType} onChange={(e) => setDocType(e.target.value ? Number(e.target.value) : "")} placeholder="Document type" options={meta.documentTypes.map((t) => ({ value: t.id, label: t.name }))} />
          <Button variant="secondary" onClick={() => (docType ? docRef.current?.click() : toast("Choose the document type first", "error"))} loading={docBusy} disabled={docs.length >= MAX_DOCUMENTS}><Upload className="size-4" />Upload document</Button>
          <input ref={docRef} type="file" accept={DOCUMENT_MIME.join(",")} hidden onChange={(e) => e.target.files?.[0] && uploadDoc(e.target.files[0])} />
        </div>
        {docs.length > 0 && (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {docs.map((doc) => (
              <li key={doc.id} className="flex items-center gap-3 px-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sand-100 text-sand-700"><FileText className="size-4" /></span>
                <a href={documentUrl(doc.id)} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold hover:underline">{doc.originalName}</p>
                  <p className="text-xs text-muted">{doc.typeName} · {(doc.bytes / 1024).toFixed(0)} KB</p>
                </a>
                <button onClick={() => removeDoc(doc)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove document"><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Additional information (LST-011, all optional) */}
      <section className="space-y-5">
        <div><h3 className="font-semibold">Additional information <span className="text-sm font-normal text-muted">(optional)</span></h3></div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Ownership type" value={g.ownershipTypeId ?? ""} placeholder="Select" onChange={(e) => setG({ ownershipTypeId: e.target.value ? Number(e.target.value) : undefined })} options={meta.ownershipTypes.map((o) => ({ value: o.id, label: o.name }))} />
          <Select label="Documentation status" value={g.documentationStatusId ?? ""} placeholder="Select" onChange={(e) => setG({ documentationStatusId: e.target.value ? Number(e.target.value) : undefined })} options={meta.documentationStatuses.map((o) => ({ value: o.id, label: o.name }))} />
          <Input label="RERA registration no." value={g.reraNumber ?? ""} onChange={(e) => setG({ reraNumber: e.target.value || undefined })} error={errors["legal.reraNumber"]} />
          <Input label="Property ID / khasra / municipal no." value={g.propertyIdentifier ?? ""} onChange={(e) => setG({ propertyIdentifier: e.target.value || undefined })} error={errors["legal.propertyIdentifier"]} />
        </div>
        <Textarea label="Remarks" value={g.remarks ?? ""} maxLength={1000} rows={3} onChange={(e) => setG({ remarks: e.target.value || undefined })} error={errors["legal.remarks"]} />
      </section>
    </div>
  );
}
