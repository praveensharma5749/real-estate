"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert, Button, Spinner } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

export default function LinkChatPage() { return <Suspense><LinkChat /></Suspense>; }

/** CAC-004: the signed-in owner confirms that a WhatsApp chat may use this account. */
function LinkChat() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [chat, setChat] = useState<{ name: string | null; numberEnd: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const fail = (err: unknown) => setError(err instanceof ApiError ? err.message : "Could not reach the server. Check your connection.");

  useEffect(() => { api<{ name: string | null; numberEnd: string | null }>(`/me/link-chat?token=${encodeURIComponent(token)}`).then(setChat, fail); }, [token]);
  async function confirm() {
    setBusy(true); setError(null);
    try { await api("/me/link-chat", { body: { token } }); setDone(true); } catch (err) { fail(err); }
    setBusy(false);
  }
  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-2xl font-bold">Link your WhatsApp chat</h1>
      {error && <div className="mt-6"><Alert tone="error">{error}</Alert></div>}
      {done ? (
        <div className="mt-6 space-y-6">
          <Alert tone="success" title="Linked">You can go back to WhatsApp and carry on there.</Alert>
          <Button variant="secondary" onClick={() => router.replace("/dashboard")}>Open dashboard</Button>
        </div>
      ) : chat ? (
        <div className="mt-6 space-y-6">
          <p className="text-ink-soft">The WhatsApp chat of <strong>{chat.name ?? "someone"}</strong>{chat.numberEnd && <> (number ending {chat.numberEnd})</>} wants to use this account. It will be able to add and change your properties.</p>
          <Alert tone="warn" title="Is this you?">Confirm only if you asked for this link yourself in WhatsApp.</Alert>
          <div className="flex gap-3">
            <Button onClick={confirm} loading={busy}>Confirm</Button>
            <Button variant="secondary" onClick={() => router.replace("/dashboard")}>This is not me</Button>
          </div>
        </div>
      ) : !error && <div className="mt-10 grid place-items-center"><Spinner className="size-7" /></div>}
    </div>
  );
}
