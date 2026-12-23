"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Alert, Button, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

// ADM-001: admin sign-in. There is no sign-up; the account comes from the API settings.
export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api("/admin/auth/login", { body: { username, password } });
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof ApiError ? (err.errors.length ? "Enter your username and password" : err.message) : "Could not reach the server. Check your connection.");
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4">
      <div className="w-full max-w-sm animate-fade-up">
        <Logo href="/admin/login" />
        <div className="card mt-8 p-6 sm:p-8">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-700"><ShieldCheck className="size-4" />Admin</p>
          <h1 className="mt-2 text-2xl font-bold">Review console</h1>
          {error && <div className="mt-5"><Alert tone="error">{error}</Alert></div>}
          <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
            <Input label="Username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
            <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" size="lg" className="w-full" loading={busy}>Log in <ArrowRight className="size-4" /></Button>
          </form>
        </div>
      </div>
    </div>
  );
}
