"use client";
import { createContext, forwardRef, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Info, Loader2, X } from "lucide-react";


import { buttonClass, cn, type Size, type Variant } from "./styles";
export { buttonClass, cn };

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }>(
  function Button({ variant, size, loading, className, children, disabled, ...rest }, ref) {
    return (
      <button ref={ref} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
        {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {children}
      </button>
    );
  });

export function ButtonLink({ href, variant, size, className, children, disabled }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode; disabled?: boolean }) {
  if (disabled) return <span aria-disabled className={buttonClass(variant, size, cn(className, "cursor-not-allowed opacity-50"))}>{children}</span>;
  return <Link href={href} className={buttonClass(variant, size, className)}>{children}</Link>;
}

// ---------------------------------------------------------------- form fields
const fieldBase = "w-full rounded-xl border bg-white px-3.5 text-[15px] text-ink placeholder:text-muted/70 transition-colors focus:outline-none focus:ring-4 disabled:bg-canvas disabled:text-muted";
const fieldState = (error?: string) => error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-line hover:border-brand-200 focus:border-brand-500 focus:ring-brand-100";

export function Field({ label, hint, error, required, htmlFor, children, className, optional }: { label?: ReactNode; hint?: ReactNode; error?: string; required?: boolean; optional?: boolean; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={htmlFor} className="flex items-baseline gap-1 text-sm font-medium text-ink-soft">
          {label}{required && <span className="text-sand-600" aria-hidden>*</span>}
          {optional && <span className="text-xs font-normal text-muted">(optional)</span>}
        </label>
      )}
      {children}
      {error ? <p className="flex items-start gap-1 text-[13px] text-red-600" role="alert"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{error}</p>
        : hint ? <p className="text-[13px] text-muted">{hint}</p> : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: string; prefix?: ReactNode; suffix?: ReactNode; optional?: boolean; wrapClass?: string };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, hint, error, prefix, suffix, required, optional, className, wrapClass, id, type, ...rest }, ref) {
  const auto = useId();
  const fid = id ?? auto;
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  return (
    <Field label={label} hint={hint} error={error} required={required} optional={optional} htmlFor={fid} className={wrapClass}>
      <div className="relative flex items-center">
        {prefix && <span className="pointer-events-none absolute left-3.5 text-sm text-muted">{prefix}</span>}
        <input ref={ref} id={fid} type={isPw && show ? "text" : type} aria-invalid={!!error} required={required}
          className={cn(fieldBase, fieldState(error), "h-11", prefix ? (String(prefix).length > 1 ? "pl-12" : "pl-8") : "", suffix || isPw ? "pr-12" : "", className)} {...rest} />
        {isPw && (
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 grid size-8 place-items-center rounded-lg text-muted hover:bg-ink/5" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
        {suffix && !isPw && <span className="pointer-events-none absolute right-3.5 text-sm text-muted">{suffix}</span>}
      </div>
    </Field>
  );
});

export function Textarea({ label, hint, error, required, optional, className, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: ReactNode; hint?: ReactNode; error?: string; optional?: boolean }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} optional={optional} htmlFor={fid}>
      <textarea id={fid} aria-invalid={!!error} className={cn(fieldBase, fieldState(error), "min-h-28 py-3 leading-relaxed", className)} {...rest} />
    </Field>
  );
}

export function Select({ label, hint, error, required, optional, placeholder, options, className, id, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode; hint?: ReactNode; error?: string; optional?: boolean; placeholder?: string; options: { value: string | number; label: string }[] }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field label={label} hint={hint} error={error} required={required} optional={optional} htmlFor={fid}>
      <div className="relative">
        <select id={fid} aria-invalid={!!error} className={cn(fieldBase, fieldState(error), "h-11 appearance-none pr-10", className)} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <svg className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 8 4 4 4-4" /></svg>
      </div>
    </Field>
  );
}

export function Checkbox({ label, checked, onChange, error, description }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; error?: string; description?: ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm text-ink-soft">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 size-[18px] shrink-0 cursor-pointer rounded-md border-line accent-brand-700" />
        <span>{label}{description && <span className="block text-[13px] text-muted">{description}</span>}</span>
      </label>
      {error && <p className="ml-8 mt-1 text-[13px] text-red-600" role="alert">{error}</p>}
    </div>
  );
}

/** Pill-style single choice (e.g. Sale / Rent / Lease). */
/** A section title inside a form step: brand bar + dark text, so groups stand apart on long steps (CHG-013 feedback). */
export function SectionHeading({ children }: { children: ReactNode }) {
  return <h3 className="flex items-center gap-2.5 text-base font-semibold text-ink"><span aria-hidden className="h-5 w-1 rounded-full bg-brand-600" />{children}</h3>;
}

/** One choice, or several when `value` is an array (then each option is a checkbox). */
export function Segmented<T extends string | number>({ value, onChange, options, size = "md", className, label }: { value: T | T[] | undefined; onChange: (v: T) => void; options: { value: T; label: ReactNode; disabled?: boolean }[]; size?: "sm" | "md"; className?: string; label?: string }) {
  const multi = Array.isArray(value);
  const on = (v: T) => (multi ? value.includes(v) : value === v);
  return (
    <div role={multi ? "group" : "radiogroup"} aria-label={label} className={cn("inline-flex rounded-xl border border-line bg-white p-1", className)}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role={multi ? "checkbox" : "radio"} aria-checked={on(o.value)} disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={cn("rounded-lg font-medium transition-all disabled:opacity-40", size === "sm" ? "px-3 py-1.5 text-[13px]" : "px-4 py-2 text-sm",
            on(o.value) ? "bg-brand-700 text-white shadow-sm" : "text-ink-soft hover:bg-brand-50")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- display
const statusStyle: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  draft: "bg-amber-50 text-amber-800 ring-amber-600/20",
  inactive: "bg-slate-100 text-slate-600 ring-slate-500/15",
  sold: "bg-sky-50 text-sky-700 ring-sky-600/15",
  rented: "bg-violet-50 text-violet-700 ring-violet-600/15",
  in_review: "bg-orange-50 text-orange-800 ring-orange-600/20",
  changes_needed: "bg-red-50 text-red-700 ring-red-600/20",
};
export const STATUS_LABEL: Record<string, string> = { active: "Active", draft: "Draft", inactive: "Inactive", sold: "Sold", rented: "Rented", in_review: "In review", changes_needed: "Changes needed" };
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", statusStyle[status], className)}>
      <span className={cn("size-1.5 rounded-full", status === "active" ? "bg-emerald-500" : status === "draft" ? "bg-amber-500" : status === "sold" ? "bg-sky-500" : status === "rented" ? "bg-violet-500" : status === "in_review" ? "bg-orange-500" : status === "changes_needed" ? "bg-red-500" : "bg-slate-400")} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "brand" | "sand"; className?: string }) {
  const t = { neutral: "bg-ink/5 text-ink-soft", brand: "bg-brand-50 text-brand-700", sand: "bg-sand-100 text-sand-700" }[tone];
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", t, className)}>{children}</span>;
}

export function Spinner({ className }: { className?: string }) { return <Loader2 className={cn("size-5 animate-spin text-brand-600", className)} aria-label="Loading" />; }

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="relative mb-5">
        <div className="absolute inset-0 -m-3 rounded-full bg-brand-100/60 blur-xl" />
        <div className="relative grid size-16 place-items-center rounded-2xl bg-linear-to-br from-brand-50 to-sand-50 text-brand-700 ring-1 ring-brand-100">{icon}</div>
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "info", title, children }: { tone?: "info" | "warn" | "error" | "success"; title?: ReactNode; children?: ReactNode }) {
  const s = {
    info: ["bg-brand-50 border-brand-100 text-brand-900", Info],
    warn: ["bg-amber-50 border-amber-200 text-amber-900", AlertTriangle],
    error: ["bg-red-50 border-red-200 text-red-800", AlertTriangle],
    success: ["bg-emerald-50 border-emerald-200 text-emerald-900", CheckCircle2],
  } as const;
  const [cls, Icon] = s[tone];
  return (
    <div className={cn("flex gap-3 rounded-xl border p-4 text-sm", cls)} role={tone === "error" ? "alert" : "status"}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 space-y-1">{title && <p className="font-semibold">{title}</p>}{children && <div className="opacity-90">{children}</div>}</div>
    </div>
  );
}

// ---------------------------------------------------------------- dialog
export function Dialog({ open, onClose, title, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: ReactNode; children?: ReactNode; footer?: ReactNode; size?: "md" | "lg" }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn("m-auto w-[calc(100%-2rem)] rounded-3xl bg-white p-0 shadow-lift backdrop:bg-brand-950/40 backdrop:backdrop-blur-sm", size === "lg" ? "max-w-2xl" : "max-w-md")}>
      {open && (
        <div className="animate-fade-up p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button onClick={onClose} className="-m-1 grid size-8 place-items-center rounded-lg text-muted hover:bg-ink/5" aria-label="Close"><X className="size-4" /></button>
          </div>
          {children && <div className="mt-3 text-sm text-ink-soft">{children}</div>}
          {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Confirm before an action that cannot be undone. Returns a function that opens it. */
export function useConfirm() {
  const [state, setState] = useState<{ title: string; body?: ReactNode; confirmLabel: string; danger?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirm = useCallback((o: { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean }) =>
    new Promise<boolean>((resolve) => setState({ confirmLabel: "Confirm", ...o, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const node = (
    <Dialog open={!!state} onClose={() => close(false)} title={state?.title}
      footer={<>
        <Button variant="secondary" onClick={() => close(false)}>Cancel</Button>
        <Button variant={state?.danger ? "danger" : "primary"} onClick={() => close(true)}>{state?.confirmLabel}</Button>
      </>}>
      {state?.body}
    </Dialog>
  );
  return [confirm, node] as const;
}

// ---------------------------------------------------------------- toasts
type Toast = { id: number; tone: "success" | "error" | "info"; text: string };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast["tone"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:pr-6" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-toast items-center gap-3 rounded-2xl bg-brand-950 px-4 py-3 text-sm text-white shadow-lift">
            {t.tone === "error" ? <AlertTriangle className="size-4 shrink-0 text-red-300" /> : t.tone === "info" ? <Info className="size-4 shrink-0 text-sand-300" /> : <CheckCircle2 className="size-4 shrink-0 text-brand-300" />}
            <span className="flex-1">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
