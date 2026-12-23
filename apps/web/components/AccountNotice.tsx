"use client";
import { Clock, ShieldX } from "lucide-react";
import { useSession } from "@/lib/session";

/** DSH-004 / AUTH-011: why everything is disabled until the admin approves the account. */
export function AccountNotice() {
  const { user } = useSession();
  if (user.approvalStatus === "approved") return null;
  const pending = user.approvalStatus === "pending";
  return (
    <div role="status" className={`mb-6 flex gap-3 rounded-2xl border p-4 text-sm ${pending ? "border-orange-200 bg-orange-50 text-orange-950" : "border-red-200 bg-red-50 text-red-900"}`}>
      {pending ? <Clock className="mt-0.5 size-5 shrink-0" /> : <ShieldX className="mt-0.5 size-5 shrink-0" />}
      <div>
        <p className="font-semibold">{pending ? "Your account is not approved yet" : "Your account is not approved"}</p>
        <p className="mt-0.5 opacity-90">{pending ? "Our team is checking it; you can add and publish properties once it is approved."
          : <>Reason: {user.approvalReason ?? "not given"}. Please contact us if you think this is a mistake.</>}</p>
      </div>
    </div>
  );
}
