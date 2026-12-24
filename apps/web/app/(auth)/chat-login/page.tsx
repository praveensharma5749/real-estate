"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function ChatLoginPage() { return <Suspense><ChatLogin /></Suspense>; }

/** CAC-005: a one-time link from the WhatsApp bot. It is used only when the person presses Continue, never by just opening it. */
function ChatLogin() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [error, setError] = useState<string | null>(token ? null : "This link is not complete. Type login in the chat for a new one.");
  const [busy, setBusy] = useState(false);

  async function go() {
    setBusy(true); setError(null);
    try { await api("/auth/link/redeem", { body: { token } }); router.replace("/dashboard"); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Could not reach the server. Check your connection."); setBusy(false); }
  }
  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold">Welcome from WhatsApp</h1>
      <p className="mt-2 text-muted">Continue to open your Real Estate IQ account on this device.</p>
      {error && <div className="mt-6"><Alert tone="error">{error}</Alert></div>}
      <Button size="lg" className="mt-8 w-full" onClick={go} loading={busy} disabled={!token}>Continue <ArrowRight className="size-4" /></Button>
      <p className="mt-8 text-center text-sm text-muted">Have a password? <Link href="/login" className="font-semibold text-brand-700 hover:underline">Log in</Link></p>
    </div>
  );
}
