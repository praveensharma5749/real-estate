"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, Inbox, LayoutDashboard, LogOut, ShieldCheck, Users } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api";

const NAV = [
  { href: "/admin", label: "Overview", short: "Overview", icon: LayoutDashboard, count: null },
  { href: "/admin/reviews", label: "Review queue", short: "Reviews", icon: Inbox, count: "reviews" },
  { href: "/admin/listings", label: "Listings", short: "Listings", icon: Building2, count: null },
  { href: "/admin/accounts", label: "Accounts", short: "Accounts", icon: Users, count: "accounts" },
] as const;

// ADM-001: confirm the admin session with the API; an expired cookie goes back to the admin login.
// ADM-008: the same layout as the seller app: sidebar on desktop, bottom bar on phones.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [counts, setCounts] = useState<{ reviews: number; accounts: number } | null>(null);
  const [admin, setAdmin] = useState<{ username: string } | null>(null);
  useEffect(() => {
    api<{ admin: { username: string } | null }>("/admin/auth/session").then(({ admin }) => (admin ? setAdmin(admin) : router.replace("/admin/login")), () => router.replace("/admin/login"));
  }, [router]);
  // How many listings and accounts wait, shown next to their links
  useEffect(() => {
    if (admin) api<{ counts: { inReview: number; accountsPending: number } }>("/admin/overview")
      .then((r) => setCounts({ reviews: r.counts.inReview, accounts: r.counts.accountsPending }), () => {});
  }, [admin, path]);

  async function logout() {
    await api("/admin/auth/logout", { body: {} }).catch(() => {});
    router.replace("/admin/login");
  }

  if (!admin) return <div className="grid min-h-dvh place-items-center"><Spinner className="size-7" /></div>;
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  const count = (k: (typeof NAV)[number]["count"]) => (k && counts ? counts[k] : 0);

  return (
    <div className="min-h-dvh lg:pl-[17rem]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17rem] flex-col border-r border-line bg-white lg:flex">
        <div className="flex items-center gap-2 px-6 py-6"><Logo href="/admin" /></div>
        <div className="px-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700"><ShieldCheck className="size-3.5" />Admin console</span>
        </div>
        <nav className="mt-6 flex-1 space-y-1 px-3" aria-label="Admin">
          {NAV.map(({ href, label, icon: Icon, count: k }) => (
            <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition",
              active(href) ? "bg-brand-50 text-brand-800" : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink")}>
              <Icon className={cn("size-[18px]", active(href) ? "text-brand-700" : "text-muted")} />
              <span className="flex-1">{label}</span>
              {!!count(k) && <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white">{count(k)}</span>}
            </Link>
          ))}
        </nav>
        <div className="m-3 rounded-2xl border border-line bg-canvas/60 p-3">
          <div className="flex items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-600 to-brand-800 text-white"><ShieldCheck className="size-5" /></div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{admin.username}</p>
              <p className="text-xs text-muted">Administrator</p>
            </div>
            <button onClick={logout} className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-white hover:text-ink" aria-label="Log out" title="Log out"><LogOut className="size-4" /></button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2"><Logo href="/admin" /><span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">Admin</span></div>
        <button onClick={logout} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-ink/5" aria-label="Log out"><LogOut className="size-[18px]" /></button>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10">{children}</main>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Admin">
        <div className="grid grid-cols-4">
          {NAV.map(({ href, short, icon: Icon, count: k }) => (
            <Link key={href} href={href} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium", active(href) ? "text-brand-700" : "text-muted")}>
              <Icon className="size-5" />{short}
              {!!count(k) && <span className="absolute right-[22%] top-1.5 rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white">{count(k)}</span>}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
