import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { cn } from "./styles";

/** Mark: a roof over an open courtyard. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden>
      <rect width="40" height="40" rx="11" className="fill-brand-700" />
      <path d="M9 19.5 20 10l11 9.5" fill="none" stroke="#E0C08F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 18v11.5h14V18" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
      <rect x="17.5" y="22" width="5" height="7.5" rx="1.2" fill="#E0C08F" />
    </svg>
  );
}

export function Logo({ href = "/", light = false, className }: { href?: string; light?: boolean; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5", className)} aria-label={`${BRAND.name} home`}>
      <LogoMark />
      <span className={cn("font-display text-xl font-bold tracking-tight", light ? "text-white" : "text-ink")}>{BRAND.name}</span>
    </Link>
  );
}
