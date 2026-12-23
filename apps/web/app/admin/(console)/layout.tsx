"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, LogOut, ShieldCheck, Users } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api";

// ADM-001: confirm the admin session with the API; an expired cookie goes back to the admin login.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, setPending] = useState<number | null>(null);
  const [admin, setAdmin] = useState<{ username: string } | null>(null);
  useEffect(() => {
    api<{ admin: { username: string } | null }>("/admin/auth/session").then(({ admin }) => (admin ? setAdmin(admin) : router.replace("/admin/login")), () => router.replace("/admin/login"));
  }, [router]);
  // ADM-005: how many accounts wait, shown on the Accounts tab
  useEffect(() => { if (admin) api<{ total: number }>("/admin/accounts?status=pending").then((r) => setPending(r.total), () => {}); }, [admin, path]);

  async function logout() {
    await api("/admin/auth/logout", { body: {} }).catch(() => {});
    router.replace("/admin/login");
  }

  if (!admin) return <div className="grid min-h-dvh place-items-center"><Spinner className="size-7" /></div>;
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo href="/admin" />
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700"><ShieldCheck className="size-3.5" />Admin</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted">
            <span className="hidden sm:inline">{admin.username}</span>
            <button onClick={logout} className="grid size-9 place-items-center rounded-lg hover:bg-ink/5 hover:text-ink" aria-label="Log out" title="Log out"><LogOut className="size-4" /></button>
          </div>
        </div>
      </header>
      <nav className="mx-auto flex max-w-6xl gap-1 px-4 pt-6 sm:px-6" aria-label="Admin">
        {[{ href: "/admin", label: "Listings", icon: Building2, on: !path.startsWith("/admin/accounts") }, { href: "/admin/accounts", label: "Accounts", icon: Users, on: path.startsWith("/admin/accounts") }].map((t) => (
          <Link key={t.href} href={t.href} className={cn("flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition", t.on ? "bg-white text-brand-800 shadow-soft ring-1 ring-line" : "text-muted hover:text-ink")}>
            <t.icon className="size-4" />{t.label}
            {t.label === "Accounts" && !!pending && <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white">{pending}</span>}
          </Link>
        ))}
      </nav>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
