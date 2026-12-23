"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, LayoutDashboard, LogOut, Plus, UserRound } from "lucide-react";
import { Logo } from "@/components/Logo";
import { AccountNotice } from "@/components/AccountNotice";
import { Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api";
import { SessionCtx } from "@/lib/session";
import type { User } from "@/lib/types";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/properties", label: "My properties", icon: Building2 },
  { href: "/account", label: "Account", icon: UserRound },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<User | null>(null);

  // AUTH-010: confirm the session with the API; an expired cookie goes back to login
  useEffect(() => {
    api<{ user: User | null }>("/auth/session").then(({ user }) => {
      if (user) setUser(user);
      else router.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    }, () => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api("/auth/logout", { body: {} }).catch(() => {});
    router.replace("/login");
  }

  if (!user) return <div className="grid min-h-dvh place-items-center"><Spinner className="size-7" /></div>;
  const active = (href: string) => path === href || (href !== "/dashboard" && path.startsWith(href) && !path.startsWith("/properties/new"));
  const canEdit = user.approvalStatus === "approved";   // AUTH-011
  const initials = user.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <SessionCtx.Provider value={{ user, setUser }}>
      <div className="min-h-dvh lg:pl-[17rem]">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17rem] flex-col border-r border-line bg-white lg:flex">
          <div className="px-6 py-6"><Logo href="/dashboard" /></div>
          <div className="px-4">
            <Link href={canEdit ? "/properties/new" : "#"} aria-disabled={!canEdit} onClick={(e) => { if (!canEdit) e.preventDefault(); }}
              className={cn("flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-800", !canEdit && "pointer-events-none opacity-50")}>
              <Plus className="size-4" /> Add property
            </Link>
          </div>
          <nav className="mt-6 flex-1 space-y-1 px-3">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition",
                active(href) ? "bg-brand-50 text-brand-800" : "text-ink-soft hover:bg-ink/[0.04] hover:text-ink")}>
                <Icon className={cn("size-[18px]", active(href) ? "text-brand-700" : "text-muted")} />{label}
              </Link>
            ))}
          </nav>
          <div className="m-3 rounded-2xl border border-line bg-canvas/60 p-3">
            <div className="flex items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand-600 to-brand-800 text-sm font-bold text-white">{initials}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{user.fullName}</p>
                <p className="text-xs capitalize text-muted">{user.role === "seller" ? "Property owner" : "Broker"}</p>
              </div>
              <button onClick={logout} className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-white hover:text-ink" aria-label="Log out" title="Log out"><LogOut className="size-4" /></button>
            </div>
          </div>
        </aside>

        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur-xl lg:hidden">
          <Logo href="/dashboard" />
          <button onClick={logout} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-ink/5" aria-label="Log out"><LogOut className="size-[18px]" /></button>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10"><AccountNotice />{children}</main>

        {/* Mobile bottom bar */}
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
          <div className="grid grid-cols-4 items-end">
            {[NAV[0], NAV[1]].map(({ href, label, icon: Icon }) => <Tab key={href} href={href} label={label === "My properties" ? "Properties" : label} icon={Icon} on={active(href)} />)}
            <Link href={canEdit ? "/properties/new" : "#"} aria-disabled={!canEdit} onClick={(e) => { if (!canEdit) e.preventDefault(); }}
              className={cn("flex flex-col items-center gap-0.5 pb-2 pt-1 text-[11px] font-medium text-brand-700", !canEdit && "pointer-events-none opacity-50")}>
              <span className="-mt-5 grid size-12 place-items-center rounded-2xl bg-brand-700 text-white shadow-glow ring-4 ring-white"><Plus className="size-5" /></span>Add
            </Link>
            <Tab href="/account" label="Account" icon={UserRound} on={active("/account")} />
          </div>
        </nav>
      </div>
    </SessionCtx.Provider>
  );
}

function Tab({ href, label, icon: Icon, on }: { href: string; label: string; icon: any; on: boolean }) {
  return (
    <Link href={href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium", on ? "text-brand-700" : "text-muted")}>
      <Icon className="size-5" />{label}
    </Link>
  );
}
