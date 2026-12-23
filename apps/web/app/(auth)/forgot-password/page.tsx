"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";
import { Alert, Button, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try { setSent((await api<{ message: string }>("/auth/forgot-password", { body: { email } })).message); }
    catch (err) { setError(err instanceof ApiError ? err.errors[0]?.message ?? err.message : "Could not reach the server."); }
    finally { setBusy(false); }
  }

  if (sent) return (
    <div className="animate-fade-up">
      <div className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><MailCheck className="size-6" /></div>
      <h1 className="mt-6 text-3xl font-bold">Check your email</h1>
      <p className="mt-3 text-muted">{sent} The link works once and expires in 30 minutes.</p>
      <Link href="/login" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="size-4" />Back to log in</Link>
    </div>
  );
  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold">Reset your password</h1>
      <p className="mt-2 text-muted">Enter the email you registered with and we’ll send you a link to set a new password.</p>
      {error && <div className="mt-6"><Alert tone="error">{error}</Alert></div>}
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <Button type="submit" size="lg" className="w-full" loading={busy}>Send reset link</Button>
      </form>
      <Link href="/login" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="size-4" />Back to log in</Link>
    </div>
  );
}
