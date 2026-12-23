import Image from "next/image";
import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/Logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,46%)]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Logo />
        <main className="mx-auto flex w-full max-w-[30rem] flex-1 flex-col justify-center py-10">{children}</main>
      </div>
      <aside className="relative hidden overflow-hidden lg:block">
        <Image src="/images/hero.webp" alt="" fill priority sizes="46vw" className="object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-brand-950/90 via-brand-950/40 to-brand-950/10" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <p className="max-w-md font-display text-3xl font-bold leading-tight text-white">One workspace for every property you list.</p>
          <ul className="mt-6 space-y-2.5 text-[15px] text-white/85">
            {["Guided 7-step listing for any property type", "Sale, rent and lease in one place", "Photos, documents and status at your fingertips"].map((t) => (
              <li key={t} className="flex items-center gap-2.5"><CheckCircle2 className="size-4 text-sand-300" />{t}</li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
