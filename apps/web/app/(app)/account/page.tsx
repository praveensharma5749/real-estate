"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, KeyRound, Mail, ShieldAlert, UserRound } from "lucide-react";
import { Alert, Badge, Button, Dialog, Input, Select, useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useLookup, useMeta, type CityRow, type StateRow } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import type { User } from "@/lib/types";

interface Broker { agencyName: string; businessAddress: string; cityId: number | null; stateId: number | null; businessPhone: string; businessEmail: string | null; reraAgentNumber: string | null }

export default function AccountPage() {
  const { user, setUser } = useSession();
  const [broker, setBroker] = useState<Broker | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { api<{ user: User; broker: Broker | null }>("/me").then((r) => { setBroker(r.broker); setReady(true); }); }, []);
  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Account</h1>
        <p className="mt-1 flex items-center gap-2 text-muted">Manage your profile and security <Badge tone="brand">{user.role === "seller" ? "Property owner" : "Broker"}</Badge></p>
      </div>
      {ready && <Profile user={user} broker={broker} onSaved={(u) => setUser(u)} />}
      <div className="grid gap-6 lg:grid-cols-2">
        <EmailCard user={user} onSaved={setUser} />
        <PasswordCard />
      </div>
      <DangerZone />
    </div>
  );
}

function Card({ icon: Icon, title, desc, children }: { icon: any; title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Icon className="size-5" /></span>
        <div><h2 className="text-lg font-semibold">{title}</h2>{desc && <p className="text-sm text-muted">{desc}</p>}</div>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Profile({ user, broker, onSaved }: { user: User; broker: Broker | null; onSaved: (u: User) => void }) {
  const toast = useToast();
  const meta = useMeta();
  const [fullName, setName] = useState(user.fullName);
  const [mobile, setMobile] = useState(user.mobile);
  const [b, setB] = useState({ agencyName: broker?.agencyName ?? "", businessAddress: broker?.businessAddress ?? "", stateId: broker?.stateId ?? "", cityId: broker?.cityId ?? "",
    businessPhone: broker?.businessPhone ?? "", businessEmail: broker?.businessEmail ?? "", reraAgentNumber: broker?.reraAgentNumber ?? "" } as Record<string, string | number>);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const india = meta?.countries[0];
  const states = useLookup<StateRow>(india ? `/meta/states?country=${india.id}` : null);
  const cities = useLookup<CityRow>(b.stateId ? `/meta/cities?state=${b.stateId}` : null);
  const setBk = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setB({ ...b, [k]: e.target.value, ...(k === "stateId" ? { cityId: "" } : {}) });

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErrors({});
    const brokerBody = user.role === "broker" ? { agencyName: b.agencyName, businessAddress: b.businessAddress, cityId: Number(b.cityId) || 0, businessPhone: b.businessPhone, businessEmail: b.businessEmail, reraAgentNumber: b.reraAgentNumber } : undefined;
    try { const r = await api<{ user: User }>("/me", { method: "PATCH", body: { fullName, mobile, broker: brokerBody } }); onSaved(r.user); toast("Profile saved"); }
    catch (err) { if (err instanceof ApiError) { setErrors(err.byField); if (!err.errors.length) toast(err.message, "error"); } }
    finally { setBusy(false); }
  }
  return (
    <Card icon={user.role === "broker" ? Briefcase : UserRound} title="Profile" desc={user.role === "broker" ? "Your details and your agency’s business details." : "Your name and mobile number."}>
      <form onSubmit={save} className="space-y-5" noValidate>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Full name" value={fullName} onChange={(e) => setName(e.target.value)} error={errors.fullName} required />
          <Input label="Mobile number" type="tel" prefix="+91" value={mobile} onChange={(e) => setMobile(e.target.value)} error={errors.mobile} required />
        </div>
        {user.role === "broker" && (
          <div className="space-y-5 border-t border-line pt-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Agency or company name" value={String(b.agencyName)} onChange={setBk("agencyName")} error={errors["broker.agencyName"]} required />
              <Input label="Business contact number" type="tel" prefix="+91" value={String(b.businessPhone)} onChange={setBk("businessPhone")} error={errors["broker.businessPhone"]} required />
            </div>
            <Input label="Business address" value={String(b.businessAddress)} onChange={setBk("businessAddress")} error={errors["broker.businessAddress"]} required />
            <div className="grid gap-5 sm:grid-cols-2">
              <Select label="State" value={b.stateId} onChange={setBk("stateId")} placeholder="Select state" options={(states ?? []).map((s) => ({ value: s.id, label: s.name }))} />
              <Select label="City" value={b.cityId} onChange={setBk("cityId")} placeholder="Select city" disabled={!b.stateId} options={(cities ?? []).map((c) => ({ value: c.id, label: c.name }))} error={errors["broker.cityId"]} required />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Business email" type="email" value={String(b.businessEmail)} onChange={setBk("businessEmail")} error={errors["broker.businessEmail"]} optional />
              <Input label="RERA agent registration no." value={String(b.reraAgentNumber)} onChange={setBk("reraAgentNumber")} error={errors["broker.reraAgentNumber"]} optional />
            </div>
          </div>
        )}
        <div className="flex justify-end"><Button type="submit" loading={busy}>Save profile</Button></div>
      </form>
    </Card>
  );
}

function EmailCard({ user, onSaved }: { user: User; onSaved: (u: User) => void }) {
  const toast = useToast();
  const [email, setEmail] = useState(user.email ?? "");
  const [currentPassword, setPw] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErrors({});
    try { const r = await api<{ user: User }>("/me/email", { body: { email, currentPassword } }); onSaved(r.user); setPw(""); toast("Email updated"); }
    catch (err) { if (err instanceof ApiError) setErrors(err.byField); }
    finally { setBusy(false); }
  }
  return (
    <Card icon={Mail} title="Email address" desc="Used to log in and to reset your password.">
      <form onSubmit={save} className="space-y-5" noValidate>
        <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Input label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setPw(e.target.value)} error={errors.currentPassword} />
        <div className="flex justify-end"><Button type="submit" variant="secondary" loading={busy} disabled={email === (user.email ?? "")}>Update email</Button></div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await api("/me/password", { body: f }); setF({ currentPassword: "", password: "", confirmPassword: "" }); toast("Password changed. Other devices were logged out."); }
    catch (err) { if (err instanceof ApiError) setErrors(err.byField); }
    finally { setBusy(false); }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Card icon={KeyRound} title="Password" desc="Changing it logs you out everywhere else.">
      <form onSubmit={save} className="space-y-5" noValidate>
        <Input label="Current password" type="password" autoComplete="current-password" value={f.currentPassword} onChange={set("currentPassword")} error={errors.currentPassword} />
        <Input label="New password" type="password" autoComplete="new-password" value={f.password} onChange={set("password")} error={errors.password} hint="8+ characters, a letter and a number" />
        <Input label="Confirm new password" type="password" autoComplete="new-password" value={f.confirmPassword} onChange={set("confirmPassword")} error={errors.confirmPassword} />
        <div className="flex justify-end"><Button type="submit" variant="secondary" loading={busy}>Change password</Button></div>
      </form>
    </Card>
  );
}

function DangerZone() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [currentPassword, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function del() {
    setBusy(true); setErrors({});
    try { await api("/me/delete", { body: { currentPassword, confirm } }); router.replace("/?deleted=1"); }
    catch (err) { if (err instanceof ApiError) setErrors(err.byField); setBusy(false); }
  }
  return (
    <section className="rounded-2xl border border-red-200 bg-red-50/40 p-5 sm:p-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-100 text-red-700"><ShieldAlert className="size-5" /></span>
          <div><h2 className="text-lg font-semibold">Delete account</h2><p className="text-sm text-muted">Permanently removes your account, all listings, photos and documents.</p></div>
        </div>
        <Button variant="danger" onClick={() => setOpen(true)}>Delete account</Button>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete your account?"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" onClick={del} loading={busy} disabled={confirm !== "DELETE" || !currentPassword}>Delete everything</Button></>}>
        <div className="space-y-4">
          <Alert tone="error">This cannot be undone. Every listing, photo and document will be deleted.</Alert>
          <Input label="Your password" type="password" value={currentPassword} onChange={(e) => setPw(e.target.value)} error={errors.currentPassword} />
          <Input label={<>Type <b>DELETE</b> to confirm</>} value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
        </div>
      </Dialog>
    </section>
  );
}
