"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert, Button, Checkbox, Input } from "@/components/ui";
import { api, ApiError, safeNext } from "@/lib/api";

export default function LoginPage() { return <Suspense><Login /></Suspense>; }


function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setFields({});
    try {
      await api("/auth/login", { body: { identifier, password, remember } });
      router.replace(safeNext(params.get("next")));
    } catch (err) {
      if (err instanceof ApiError) { setFields(err.byField); if (!err.errors.length) setError(err.message); }
      else setError("Could not reach the server. Check your connection.");
      setBusy(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold">Welcome back</h1>
      <p className="mt-2 text-muted">Log in with your email or mobile number.</p>
      {params.get("reset") === "1" && <div className="mt-6"><Alert tone="success" title="Password updated">Log in with your new password.</Alert></div>}
      {error && <div className="mt-6"><Alert tone="error">{error}</Alert></div>}
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <Input label="Email or mobile number" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} error={fields.identifier} placeholder="you@example.com or 98765 43210" autoFocus />
        <div>
          <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={fields.password} />
          <div className="mt-2 text-right"><Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">Forgot password?</Link></div>
        </div>
        <Checkbox label="Keep me signed in for 30 days" checked={remember} onChange={setRemember} />
        <Button type="submit" size="lg" className="w-full" loading={busy}>Log in <ArrowRight className="size-4" /></Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">New here? <Link href="/register" className="font-semibold text-brand-700 hover:underline">Create a free account</Link></p>
    </div>
  );
}
