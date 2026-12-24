import { normaliseMobile } from "@re/shared";
import { plain } from "./engine.js";

/** Reading what people type: Hindi digits, "42 lakh", "200 gaj", "1 Feb". */
export const digits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));

export function readMobile(s: string): string | undefined {
  const m = normaliseMobile(digits(s));
  return /^[6-9]\d{9}$/.test(m) ? m : undefined;
}
