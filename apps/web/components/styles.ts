// Plain helpers usable from server and client components.
export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------------------------------------------------------------- buttons
export type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent" | "white";
export type Size = "sm" | "md" | "lg";
const variants: Record<Variant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 hover:shadow-glow active:bg-brand-900",
  secondary: "bg-white text-ink border border-line hover:border-brand-300 hover:bg-brand-50/60",
  ghost: "text-ink-soft hover:bg-ink/5",
  danger: "bg-red-600 text-white hover:bg-red-700",
  accent: "bg-sand-400 text-brand-950 hover:bg-sand-300",
  white: "bg-white text-brand-900 hover:bg-sand-50",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm gap-1.5 rounded-xl",
  md: "h-11 px-5 text-sm gap-2 rounded-xl",
  lg: "h-13 px-7 text-base gap-2.5 rounded-2xl",
};
export const buttonClass = (v: Variant = "primary", s: Size = "md", extra?: string) =>
  cn("inline-flex items-center justify-center font-semibold transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap", variants[v], sizes[s], extra);

