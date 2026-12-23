import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BadgeCheck, BarChart3, Building2, Camera, CheckCircle2, ClipboardList, FileLock2, Images, LandPlot,
  LayoutDashboard, ListChecks, MapPin, Pencil, Rocket, ShieldCheck, Sparkles, UserPlus, Users,
} from "lucide-react";
import { LandingNav } from "@/components/landing/LandingNav";
import { Logo } from "@/components/Logo";
import { buttonClass } from "@/components/styles";
import { BRAND } from "@/lib/brand";

// LND-003: numbers shown are read from master data, never invented.
async function stats(): Promise<{ cities: number; localities: number; propertyTypes: number } | null> {
  try {
    const r = await fetch(`${process.env.API_INTERNAL_URL ?? "http://localhost:4000"}/api/v1/meta`, { next: { revalidate: 300 } });
    return r.ok ? (await r.json()).stats : null;
  } catch { return null; }
}

export default async function Landing() {
  const s = await stats();
  return (
    <div className="overflow-x-clip">
      <LandingNav />

      {/* ---------------- Hero */}
      <section className="relative pt-28 sm:pt-32 lg:pt-36">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[radial-gradient(60%_60%_at_80%_0%,var(--color-brand-100),transparent_70%),radial-gradient(40%_50%_at_0%_30%,var(--color-sand-100),transparent_70%)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/70 px-3 py-1.5 text-xs font-semibold text-brand-700 shadow-soft backdrop-blur">
              <Sparkles className="size-3.5 text-sand-500" /> For property owners and brokers across India
            </span>
            <h1 className="mt-6 text-[2.6rem] font-extrabold leading-[1.05] sm:text-6xl lg:text-[4.1rem]">
              List your property<br className="hidden sm:block" /> the way it <span className="relative whitespace-nowrap text-brand-700">
                deserves
                <svg viewBox="0 0 220 14" className="absolute -bottom-2 left-0 h-3 w-full" preserveAspectRatio="none" aria-hidden><path d="M2 10c50-7 150-9 216-4" fill="none" stroke="var(--color-sand-400)" strokeWidth="5" strokeLinecap="round" /></svg>
              </span><br /> to be seen.
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">
              {BRAND.name} gives owners and brokers one professional workspace to create rich listings for sale, rent or lease —
              homes, offices, shops and land — and to manage every one of them from a single dashboard.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/register?role=seller" className={buttonClass("primary", "lg")}>List as an owner <ArrowRight className="size-4" /></Link>
              <Link href="/register?role=broker" className={buttonClass("secondary", "lg")}><Users className="size-4" /> Join as a broker</Link>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft">
              {["Free to get started", "No approval wait", "Your documents stay private"].map((t) => (
                <li key={t} className="flex items-center gap-1.5"><CheckCircle2 className="size-4 text-brand-600" />{t}</li>
              ))}
            </ul>
          </div>

          {/* Imagery with product UI layered on top */}
          <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
            <div className="relative aspect-[4/4.4] overflow-hidden rounded-[2rem] shadow-lift ring-1 ring-black/5 sm:aspect-[4/3.6]">
              <Image src="/images/hero.webp" alt="Modern home with a large tree at dusk" fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
              <div className="absolute inset-0 bg-linear-to-t from-brand-950/50 via-transparent to-transparent" />
            </div>
            <div className="absolute -left-3 bottom-8 w-[15.5rem] animate-fade-up rounded-2xl bg-white/95 p-4 shadow-lift ring-1 ring-black/5 backdrop-blur sm:-left-10 [animation-delay:200ms]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Your listing</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"><span className="size-1.5 rounded-full bg-emerald-500" />Active</span>
              </div>
              <p className="mt-2 font-display text-[15px] font-semibold leading-snug">3 BHK apartment, 1,450 sq ft</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><MapPin className="size-3" />Your locality, your city</p>
              <div className="mt-3 flex items-end justify-between border-t border-line pt-3">
                <span className="font-display text-lg font-bold text-brand-800">₹82 lakh</span>
                <span className="text-[11px] text-muted">₹5,655 / sq ft</span>
              </div>
            </div>
            <div className="absolute -right-2 top-8 w-52 animate-fade-up rounded-2xl bg-brand-900/95 p-4 text-white shadow-lift backdrop-blur sm:-right-8 [animation-delay:350ms]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-200">Listing progress</p>
              <div className="mt-3 flex gap-1">{Array.from({ length: 7 }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < 5 ? "bg-sand-300" : "bg-white/20"}`} />)}</div>
              <p className="mt-2.5 text-sm font-medium">Step 6 of 7 · Photos</p>
              <p className="text-xs text-brand-200">Saved as draft automatically</p>
            </div>
          </div>
        </div>

        {/* LND-003 real numbers only */}
        <div className="mx-auto mt-20 max-w-7xl px-5 sm:px-8">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-soft md:grid-cols-4">
            {[
              [s ? `${s.cities}` : "Major", "cities supported"],
              [s ? `${s.localities}+` : "Hundreds of", "localities to choose from"],
              [s ? `${s.propertyTypes}` : "All", "property types"],
              ["3", "ways to list: sale, rent, lease"],
            ].map(([n, l]) => (
              <div key={l} className="bg-white px-6 py-6">
                <dt className="sr-only">{l}</dt>
                <dd className="font-display text-3xl font-bold text-brand-800">{n}</dd>
                <dd className="mt-1 text-sm text-muted">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------------- What the platform does */}
      <section id="platform" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 lg:py-32">
        <div className="max-w-2xl">
          <p className="eyebrow">The platform</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-[2.6rem] sm:leading-tight">Everything you need to present and manage property — nothing you don’t.</h2>
        </div>
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {[
            [ListChecks, "A guided 7-step listing", "Basics, location, details, pricing, amenities, media and a final review. The form adapts to the property type, so you only answer what matters."],
            [LayoutDashboard, "One dashboard for every listing", "See active, draft and inactive listings at a glance. Search, filter, edit, pause or mark as sold in a couple of clicks."],
            [FileLock2, "Private documents", "Attach sale deeds, tax receipts or approvals for your own records. Only you can open them."],
          ].map(([Icon, t, b]: any) => (
            <div key={t} className="group card p-7 transition hover:-translate-y-1 hover:shadow-lift">
              <div className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition group-hover:bg-brand-700 group-hover:text-white"><Icon className="size-5" /></div>
              <h3 className="mt-6 text-lg font-semibold">{t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- Highlights: categories */}
      <section className="bg-white py-24 lg:py-32">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="eyebrow">Highlights</p>
              <h2 className="mt-3 text-3xl font-bold sm:text-[2.6rem] sm:leading-tight">Built for every kind of property.</h2>
            </div>
            <p className="max-w-md text-muted">Residential, commercial and land each get their own fields, amenities and pricing — so every listing reads like it was written by a professional.</p>
          </div>
          <div className="mt-14 grid gap-5 md:grid-cols-6 md:grid-rows-2">
            <Tile className="md:col-span-3 md:row-span-2 min-h-[22rem]" img="/images/apartments.webp" alt="Apartment building" icon={Building2} title="Residential" text="Flats, builder floors, houses, villas, studios and penthouses." />
            <Tile className="md:col-span-3 min-h-[15rem]" img="/images/offices.webp" alt="Office towers" icon={BarChart3} title="Commercial" text="Offices, shops and showrooms, warehouses and co-working." />
            <Tile className="md:col-span-3 min-h-[15rem]" img="/images/villa.webp" alt="White villa with a pool" icon={LandPlot} title="Land & plots" text="Residential and commercial plots and agricultural land." />
          </div>
        </div>
      </section>

      {/* ---------------- Sellers */}
      <Split id="sellers" eyebrow="For owners" title="Sell or rent your own property with confidence."
        img="/images/living.webp" alt="Bright living room"
        points={[
          [Pencil, "Write it once, properly", "Clear prompts for every detail buyers and tenants ask about — area, floor, facing, furnishing, possession."],
          [Camera, "Photos that look their best", "Upload up to 30 photos, pick the cover and drag to reorder. We strip hidden location data from every image."],
          [ShieldCheck, "Stay in control", "Pause a listing whenever you like, edit it anytime, and mark it sold or rented when you are done."],
        ]}
        cta={["/register?role=seller", "Create an owner account"]} />

      {/* ---------------- Brokers */}
      <Split id="brokers" reverse eyebrow="For brokers" title="Run your whole inventory from one place."
        img="/images/interior.webp" alt="Furnished apartment interior"
        points={[
          [Users, "Your agency, your profile", "Register with your agency details and RERA number, and present a consistent, professional brand."],
          [ClipboardList, "Owner details on record", "Keep each property owner’s name, mobile and authorisation with the listing — required before it goes live."],
          [Images, "Faster with every listing", "Search by reference or locality, filter by status, and update prices and photos in seconds."],
        ]}
        cta={["/register?role=broker", "Create a broker account"]} />

      {/* ---------------- How it works */}
      <section id="how" className="scroll-mt-24 bg-brand-950 py-24 text-white lg:py-32">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-300">How it works</p>
            <h2 className="mt-3 text-3xl font-bold text-white sm:text-[2.6rem] sm:leading-tight">From sign-up to live listing in four steps.</h2>
          </div>
          <ol className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [UserPlus, "Create your account", "Register as an owner or a broker. No approval wait — you can start right away."],
              [ListChecks, "Add the details", "Follow the 7 steps. Save as a draft at any point and come back later."],
              [Camera, "Upload photos & documents", "At least 3 photos and a cover. Documents stay private to you."],
              [Rocket, "Review and publish", "We check everything is complete, then your listing goes live instantly."],
            ].map(([Icon, t, b]: any, i) => (
              <li key={t} className="relative rounded-2xl border border-white/10 bg-white/[0.04] p-7">
                <span className="font-display text-5xl font-extrabold text-white/10">0{i + 1}</span>
                <div className="mt-4 grid size-11 place-items-center rounded-xl bg-sand-300 text-brand-950"><Icon className="size-5" /></div>
                <h3 className="mt-5 text-lg font-semibold text-white">{t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-brand-100/80">{b}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------- Final CTA */}
      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-linear-to-br from-brand-700 via-brand-800 to-brand-950 px-7 py-16 text-center shadow-lift sm:px-16">
          <div aria-hidden className="absolute -right-20 -top-24 size-80 rounded-full bg-sand-300/20 blur-3xl" />
          <div aria-hidden className="absolute -bottom-28 -left-16 size-80 rounded-full bg-brand-400/30 blur-3xl" />
          <BadgeCheck className="relative mx-auto size-10 text-sand-300" />
          <h2 className="relative mx-auto mt-5 max-w-2xl text-3xl font-bold text-white sm:text-5xl">Your next listing could be live today.</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-brand-100">Create a free account in under a minute and publish your first property whenever you are ready.</p>
          <div className="relative mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/register" className={buttonClass("accent", "lg")}>Create free account <ArrowRight className="size-4" /></Link>
            <Link href="/login" className={buttonClass("white", "lg", "bg-white/10 text-white hover:bg-white/20")}>I already have an account</Link>
          </div>
        </div>
      </section>

      {/* ---------------- Footer */}
      <footer className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">{BRAND.tagline}. For owners and brokers listing residential, commercial and land properties.</p>
          </div>
          <div>
            <p className="text-sm font-semibold">Platform</p>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              <li><a href="#platform" className="hover:text-ink">Features</a></li>
              <li><a href="#how" className="hover:text-ink">How it works</a></li>
              <li><Link href="/register" className="hover:text-ink">Create account</Link></li>
              <li><Link href="/login" className="hover:text-ink">Log in</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold">Who it’s for</p>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              <li><a href="#sellers" className="hover:text-ink">Property owners</a></li>
              <li><a href="#brokers" className="hover:text-ink">Brokers and agencies</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-5 py-6 text-xs text-muted sm:flex-row sm:px-8">
            <p>© {new Date().getFullYear()} {BRAND.name}. All rights reserved.</p>
            <p>Photography from Unsplash, used under the Unsplash License.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Tile({ className, img, alt, icon: Icon, title, text }: { className?: string; img: string; alt: string; icon: any; title: string; text: string }) {
  return (
    <div className={`group relative overflow-hidden rounded-3xl ${className}`}>
      <Image src={img} alt={alt} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover transition duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-linear-to-t from-brand-950/85 via-brand-950/25 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-7 text-white">
        <div className="mb-3 grid size-10 place-items-center rounded-xl bg-white/15 backdrop-blur"><Icon className="size-5" /></div>
        <h3 className="text-2xl font-bold text-white">{title}</h3>
        <p className="mt-1 max-w-sm text-sm text-white/80">{text}</p>
      </div>
    </div>
  );
}

function Split({ id, eyebrow, title, img, alt, points, cta, reverse }: { id: string; eyebrow: string; title: string; img: string; alt: string; points: [any, string, string][]; cta: [string, string]; reverse?: boolean }) {
  return (
    <section id={id} className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 lg:py-28">
      <div className={`grid items-center gap-12 lg:grid-cols-2 lg:gap-20 ${reverse ? "lg:[&>*:first-child]:order-2" : ""}`}>
        <div className="relative">
          <div className="relative aspect-[5/4] overflow-hidden rounded-[2rem] shadow-lift">
            <Image src={img} alt={alt} fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
          </div>
          <div aria-hidden className={`absolute -z-10 size-40 rounded-3xl bg-sand-200 ${reverse ? "-right-5 -top-5" : "-bottom-5 -left-5"}`} />
        </div>
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-[2.4rem] sm:leading-tight">{title}</h2>
          <ul className="mt-9 space-y-7">
            {points.map(([Icon, t, b]) => (
              <li key={t} className="flex gap-4">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-soft ring-1 ring-line"><Icon className="size-5" /></div>
                <div><h3 className="font-semibold">{t}</h3><p className="mt-1 text-[15px] leading-relaxed text-muted">{b}</p></div>
              </li>
            ))}
          </ul>
          <Link href={cta[0]} className={buttonClass("primary", "lg", "mt-10")}>{cta[1]} <ArrowRight className="size-4" /></Link>
        </div>
      </div>
    </section>
  );
}
