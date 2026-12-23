"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Logo } from "../Logo";
import { ButtonLink, cn } from "../ui";

const links = [["#platform", "Platform"], ["#sellers", "For owners"], ["#brokers", "For brokers"], ["#how", "How it works"]] as const;

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-all duration-300", scrolled || open ? "border-b border-line/80 bg-canvas/85 backdrop-blur-xl" : "bg-transparent")}>
      <nav className="mx-auto flex h-18 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {links.map(([h, l]) => <a key={h} href={h} className="rounded-lg px-3.5 py-2 text-sm font-medium text-ink-soft transition hover:bg-ink/5 hover:text-ink">{l}</a>)}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <ButtonLink href="/login" variant="ghost">Log in</ButtonLink>
          <ButtonLink href="/register">Create free account</ButtonLink>
        </div>
        <button className="grid size-10 place-items-center rounded-xl text-ink md:hidden" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>
      {open && (
        <div className="animate-fade-up border-t border-line/70 px-5 pb-6 pt-2 md:hidden">
          {links.map(([h, l]) => <a key={h} href={h} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 text-base font-medium text-ink-soft hover:bg-ink/5">{l}</a>)}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/login" className="grid h-11 place-items-center rounded-xl border border-line bg-white text-sm font-semibold">Log in</Link>
            <Link href="/register" className="grid h-11 place-items-center rounded-xl bg-brand-700 text-sm font-semibold text-white">Register</Link>
          </div>
        </div>
      )}
    </header>
  );
}
