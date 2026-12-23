"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Briefcase, Check, Home } from "lucide-react";
import { Alert, Button, Checkbox, Input, Select, cn } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useLookup, useMeta, type CityRow, type StateRow } from "@/lib/hooks";

export default function RegisterPage() { return <Suspense><Register /></Suspense>; }

function Register() {
  const router = useRouter();
  const params = useSearchParams();
  const meta = useMeta();
  const [role, setRole] = useState<"seller" | "broker">(params.get("role") === "broker" ? "broker" : "seller");
  const [f, setF] = useState({ fullName: "", email: "", mobile: "", password: "", confirmPassword: "" });
  const [b, setB] = useState({ agencyName: "", businessAddress: "", stateId: "", cityId: "", businessPhone: "", businessEmail: "", reraAgentNumber: "" });
  const [acceptTerms, setTerms] = useState(false);
  const [confirmAdult, setAdult] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const india = meta?.countries[0];
  const states = useLookup<StateRow>(india ? `/meta/states?country=${india.id}` : null);
  const cities = useLookup<CityRow>(b.stateId ? `/meta/cities?state=${b.stateId}` : null);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const setBk = (k: keyof typeof b) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setB({ ...b, [k]: e.target.value, ...(k === "stateId" ? { cityId: "" } : {}) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({}); setError(null);
    const broker = role === "broker" ? {
      agencyName: b.agencyName, businessAddress: b.businessAddress, cityId: Number(b.cityId) || 0,
      businessPhone: b.businessPhone, businessEmail: b.businessEmail, reraAgentNumber: b.reraAgentNumber,
    } : undefined;
    try {
      await api("/auth/register", { body: { role, ...f, acceptTerms, confirmAdult, broker } });
      router.replace("/dashboard?welcome=1");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.byField);
        if (!err.errors.length) setError(err.message);
        else document.querySelector("[aria-invalid=true]")?.scrollIntoView({ behavior: "smooth", block: "center" });
      } else setError("Could not reach the server. Check your connection.");
      setBusy(false);
    }
  }

  const roles = [
    { v: "seller" as const, icon: Home, t: "Property owner", d: "List property you own" },
    { v: "broker" as const, icon: Briefcase, t: "Broker / agent", d: "List on behalf of owners" },
  ];
  return (
    <div className="animate-fade-up">
      <h1 className="text-3xl font-bold">Create your account</h1>
      <p className="mt-2 text-muted">Free, and you can start listing straight away.</p>
      {error && <div className="mt-6"><Alert tone="error">{error}</Alert></div>}

      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-soft">I am a</legend>
          <div className="grid grid-cols-2 gap-3">
            {roles.map(({ v, icon: Icon, t, d }) => (
              <button key={v} type="button" onClick={() => setRole(v)} aria-pressed={role === v}
                className={cn("relative rounded-2xl border p-4 text-left transition-all", role === v ? "border-brand-600 bg-brand-50/70 ring-4 ring-brand-100" : "border-line bg-white hover:border-brand-200")}>
                <span className={cn("absolute right-3 top-3 grid size-5 place-items-center rounded-full border", role === v ? "border-brand-700 bg-brand-700 text-white" : "border-line")}>{role === v && <Check className="size-3" />}</span>
                <Icon className={cn("size-5", role === v ? "text-brand-700" : "text-muted")} />
                <p className="mt-3 text-sm font-semibold">{t}</p>
                <p className="text-xs text-muted">{d}</p>
              </button>
            ))}
          </div>
        </fieldset>

        <Input label="Full name" autoComplete="name" value={f.fullName} onChange={set("fullName")} error={errors.fullName} required />
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Email" type="email" autoComplete="email" value={f.email} onChange={set("email")} error={errors.email} required />
          <Input label="Mobile number" type="tel" inputMode="tel" autoComplete="tel-national" prefix="+91" value={f.mobile} onChange={set("mobile")} error={errors.mobile} required placeholder="98765 43210" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Input label="Password" type="password" autoComplete="new-password" value={f.password} onChange={set("password")} error={errors.password} required hint="8+ characters, a letter and a number" />
          <Input label="Confirm password" type="password" autoComplete="new-password" value={f.confirmPassword} onChange={set("confirmPassword")} error={errors.confirmPassword} required />
        </div>

        {role === "broker" && (
          <div className="animate-fade-up space-y-5 rounded-2xl border border-sand-200 bg-sand-50/60 p-5">
            <div><p className="font-semibold">Business details</p><p className="text-sm text-muted">Shown on your profile and kept with your listings.</p></div>
            <Input label="Agency or company name" value={b.agencyName} onChange={setBk("agencyName")} error={errors["broker.agencyName"]} required />
            <Input label="Business address" value={b.businessAddress} onChange={setBk("businessAddress")} error={errors["broker.businessAddress"]} required />
            <div className="grid gap-5 sm:grid-cols-2">
              <Select label="State" value={b.stateId} onChange={setBk("stateId")} placeholder="Select state" options={(states ?? []).map((s) => ({ value: s.id, label: s.name }))} required />
              <Select label="City" value={b.cityId} onChange={setBk("cityId")} placeholder={b.stateId ? (cities?.length === 0 ? "No cities yet" : "Select city") : "Select state first"} disabled={!b.stateId}
                options={(cities ?? []).map((c) => ({ value: c.id, label: c.name }))} error={errors["broker.cityId"]} required />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Business contact number" type="tel" prefix="+91" value={b.businessPhone} onChange={setBk("businessPhone")} error={errors["broker.businessPhone"]} required />
              <Input label="Business email" type="email" value={b.businessEmail} onChange={setBk("businessEmail")} error={errors["broker.businessEmail"]} optional />
            </div>
            <Input label="RERA agent registration no." value={b.reraAgentNumber} onChange={setBk("reraAgentNumber")} error={errors["broker.reraAgentNumber"]} optional />
          </div>
        )}

        <div className="space-y-3 pt-1">
          <Checkbox checked={acceptTerms} onChange={setTerms} error={errors.acceptTerms} label={<>I accept the terms of use and privacy notice</>} />
          <Checkbox checked={confirmAdult} onChange={setAdult} error={errors.confirmAdult} label="I confirm I am 18 years or older" />
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Create account <ArrowRight className="size-4" /></Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">Already registered? <Link href="/login" className="font-semibold text-brand-700 hover:underline">Log in</Link></p>
    </div>
  );
}
