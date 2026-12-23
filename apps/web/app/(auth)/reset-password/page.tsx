"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert, Button, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function ResetPage() { return <Suspense><Reset /></Suspense>; }

function Reset() {
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirm] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(token ? null : "This link has expired. Request a new one.");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setFields({});
    try {
      await api("/auth/reset-password", { body: { token, password, confirmPassword } });
      router.replace("/login?reset=1");
    } catch (err) {
      if (err instanceof ApiError) { setFields(err.byField); if (!err.errors.length || err.byField.token) setError(err.byField.token ? "This link has expired. Request a new one." : err.message); }
      setBusy(false);
    }
  }
  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold">Choose a new password</h1>
      <p className="mt-2 text-muted">Use at least 8 characters with a letter and a number. You will be logged out on other devices.</p>
      {error && <div className="mt-6"><Alert tone="error">{error} <Link href="/forgot-password" className="font-semibold underline">Request a new link</Link></Alert></div>}
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <Input label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fields.password} />
        <Input label="Confirm new password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} error={fields.confirmPassword} />
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!token}>Set new password</Button>
      </form>
    </div>
  );
}
