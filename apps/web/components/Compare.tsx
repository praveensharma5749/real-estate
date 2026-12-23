"use client";
import { Check, Copy, X } from "lucide-react";
import { cn } from "./ui";
import type { CompareRow } from "@/lib/types";

/**
 * LST-024 / ADM-007: "This listing" and the matching listing side by side; differing rows highlighted.
 * Rows without values (another user's listing, D7) show only Same / Different.
 */
export function CompareTable({ rows, thisLabel = "This listing", otherLabel = "Other listing" }: { rows: CompareRow[]; thisLabel?: string; otherLabel?: string }) {
  const values = rows.some((r) => r.this !== undefined);
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-line">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-canvas text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">Detail</th>
            {values ? <><th className="px-3 py-2 font-medium">{thisLabel}</th><th className="px-3 py-2 font-medium">{otherLabel}</th></> : <th className="px-3 py-2 font-medium">Compared with the other listing</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.label} className={cn(!r.same && "bg-amber-50")}>
              <td className="px-3 py-2 text-ink-soft">{r.label}</td>
              {values ? <>
                <td className={cn("px-3 py-2", !r.same && "font-semibold text-ink")}>{r.this}</td>
                <td className={cn("px-3 py-2", !r.same && "font-semibold text-ink")}>{r.other}</td>
              </> : <td className="px-3 py-2"><SameMark same={r.same} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SameMark({ same }: { same: boolean }) {
  return same
    ? <span className="inline-flex items-center gap-1 font-medium text-emerald-700"><Check className="size-3.5" />Same</span>
    : <span className="inline-flex items-center gap-1 font-semibold text-amber-800"><X className="size-3.5" />Different</span>;
}

/** The "Possibly duplicate" tag (LST-024 / ADM-007). */
export function DuplicateTag({ className }: { className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-200", className)}><Copy className="size-3" />Possibly duplicate</span>;
}
