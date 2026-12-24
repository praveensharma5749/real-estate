import { normaliseMobile } from "@re/shared";
import { plain } from "./engine.js";

/** Reading what people type: Hindi digits, "42 lakh", "200 gaj", "1 Feb". */
export const digits = (s: string) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));

export function readMobile(s: string): string | undefined {
  const m = normaliseMobile(digits(s));
  return /^[6-9]\d{9}$/.test(m) ? m : undefined;
}

const CRORE = /^(cr|crore|crores|करोड़|करोड)$/u, LAKH = /^(l|lac|lacs|lakh|lakhs|लाख)$/u, THOUSAND = /^(k|thousand|hazar|hazaar|हज़ार|हजार)$/u;
const AMOUNT = /(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(\p{L}[\p{L}\p{M}]*)?/iu;

/** The first amount of money in the text, in whole rupees: "18,000", "18k", "42 lakh", "1.2 cr". */
export function readMoney(s: string): number | undefined {
  const m = AMOUNT.exec(digits(s).normalize("NFC").toLowerCase());
  if (!m) return undefined;
  const unit = m[2]?.normalize("NFC") ?? "", n = Number(m[1].replace(/,/g, ""));
  const x = CRORE.test(unit) ? 1e7 : LAKH.test(unit) ? 1e5 : THOUSAND.test(unit) ? 1e3 : 1;
  const v = Math.round(n * x);
  return Number.isFinite(v) ? v : undefined;
}

const NONE = new Set(["none", "no", "nil", "nothing", "zero", "nahi", "nahin", "koi nahi", "नहीं", "कोई नहीं", "कुछ नहीं", "0"]);
export const isNone = (s: string) => NONE.has(plain(digits(s)));

/** The first whole number: "3 BHK", "ground floor" (0), "basement" (-1), "none" (0). */
export function readCount(s: string): number | undefined {
  const t = plain(digits(s));
  if (/(^| )(ground|ग्राउंड)( |$)/u.test(t) || isNone(s)) return 0;
  if (/(^| )(basement|बेसमेंट)( |$)/u.test(t)) return -1;
  const m = /\d+/.exec(t);
  return m && m[0].length <= 4 ? Number(m[0]) : undefined;
}

const UNITS: [string, RegExp][] = [
  ["sq_yd", /sq\.?\s*(yd|yard)s?|square\s*yards?|\bgaj\b|गज/iu], ["sq_m", /sq\.?\s*(m|mt|mtr|meter|metre)s?\b|square\s*met|वर्ग\s*मीटर/iu],
  ["acre", /\bacres?\b|एकड़/iu], ["sq_ft", /sq\.?\s*(ft|feet|foot)|square\s*f|\bsft\b|\bsqft\b|वर्ग\s*फ/iu],
];
/** "1200", "1,200 sq ft", "200 gaj". The unit is a code from area_units, when one was written. */
export function readArea(s: string): { value: number; unit?: string } | undefined {
  const t = digits(s), m = /\d[\d,]*(\.\d+)?/.exec(t);
  const value = m ? Number(m[0].replace(/,/g, "")) : NaN;
  return value > 0 ? { value, unit: UNITS.find(([, re]) => re.test(t))?.[0] } : undefined;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "today", "1 Feb", "1 Feb 2027", "Feb 2027", "01/02/2027", "2027-02-01" as YYYY-MM-DD, India time. */
export function readDate(s: string, now: Date): string | undefined {
  const today = new Date(now.getTime() + 5.5 * 3_600_000), t = digits(s).toLowerCase().trim();
  const iso = (y: number, m: number, d: number) => {
    const x = new Date(Date.UTC(y, m, d));
    return x.getUTCMonth() === m && x.getUTCDate() === d && y >= 2000 && y < 2100 ? x.toISOString().slice(0, 10) : undefined;
  };
  if (/^(today|now|immediately|immediate|ready|abhi|aaj|आज|अभी|तुरंत)$/u.test(t)) return today.toISOString().slice(0, 10);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return iso(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (m) return iso(+m[3], +m[2] - 1, +m[1]);
  m = /^(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?([a-z]{3,9})\.?,?(?:\s+(\d{4}))?$/.exec(t);
  const month = m ? MONTHS.indexOf(m[2].slice(0, 3)) : -1;
  if (!m || month < 0 || (!m[1] && !m[3])) return undefined;
  const day = m[1] ? +m[1] : 1;
  if (m[3]) return iso(+m[3], month, day);
  const y = today.getUTCFullYear(), d = iso(y, month, day);             // no year: the next one to come
  return d && d < today.toISOString().slice(0, 10) ? iso(y + 1, month, day) : d;
}

/** "Parking 2 lakh, Club 50000 monthly". Undefined when a part has no name or no amount. */
export function readCharges(s: string): { name: string; amount: number; frequency: "one_time" | "monthly" | "yearly" }[] | undefined {
  const out = [];
  for (const part of s.split(/[;\n]+|,(?=\s*[^\d\s])/u).map((x) => x.trim()).filter(Boolean)) {
    const at = /(?:₹|\brs\.?|\binr)?\s*[\d०-९]/iu.exec(part), amount = readMoney(part);
    const name = at ? part.slice(0, at.index).replace(/[\s:=-]+$/u, "").trim() : "";
    if (!amount || name.length < 2 || name.length > 80) return undefined;
    out.push({ name, amount, frequency: /month|mahin|महीन/iu.test(part) ? "monthly" as const : /year|annual|saal|साल/iu.test(part) ? "yearly" as const : "one_time" as const });
  }
  return out.length && out.length <= 10 ? out : undefined;
}

/** CLS-009: a change to a live listing, written in plain words. */
export type Change =
  | { kind: "price" | "rent" | "deposit" | "maintenance"; value: number }
  | { kind: "available"; date: string }
  | { kind: "status"; status: "active" | "inactive" | "sold" | "rented" };
export function readChange(s: string, now: Date): Change | undefined {
  const t = plain(digits(s)), has = (re: RegExp) => re.test(t);
  if (t.length > 80) return undefined;
  if (has(/^((mark|it is|its|property|flat|house|plot|now|already) )*(sold|bik gaya|bik gayi|बिक गया|बिक गयी|बिक गई)( out)?$/u)) return { kind: "status", status: "sold" };
  if (has(/^((mark|it is|its|property|flat|house|now|already) )*(rented|rented out|kiraye par de diya|kiraye pe de diya|किराये पर दे दिया|किराए पर दे दिया)$/u)) return { kind: "status", status: "rented" };
  if (has(/^(pause|hide|deactivate|inactive|रोको|रोक दो)( (it|listing|my listing))?$/u)) return { kind: "status", status: "inactive" };
  if (has(/^(renew|active|activate|unpause|resume|available again|चालू करो|फिर चालू करो)( (it|listing|my listing))?$/u)) return { kind: "status", status: "active" };
  const from = /^(?:change |set )?(?:available|vacant|khali|खाली)(?: from| on)?(?: date)?(?: to)? (.+)$/iu.exec(digits(s).trim());
  if (from) { const date = readDate(from[1].trim(), now); return date ? { kind: "available", date } : undefined; }
  const kinds: [Exclude<Change["kind"], "available" | "status">, RegExp][] = [
    ["deposit", /(^| )(deposit|security|जमा|डिपॉज़िट|डिपॉजिट)( |$)/u], ["maintenance", /(^| )(maintenance|मेंटेनेंस)( |$)/u],
    ["price", /(^| )(price|rate|kimat|keemat|daam|कीमत|क़ीमत|दाम)( |$)/u], ["rent", /(^| )(rent|kiraya|किराया|भाड़ा)( |$)/u],
  ];
  const hit = kinds.find(([, re]) => has(re));
  if (!hit || !/\d/.test(t)) return undefined;
  // "rent under 15k near ..." is a search, not a change
  if (/(^| )(under|below|near|upto|up to|budget|chahiye|need|want|looking|चाहिए)( |$)/u.test(t)) return undefined;
  const value = readMoney(s);
  return value === undefined ? undefined : { kind: hit[0], value };
}

/** Names that match what was typed: the same, then containing it, then a small spelling mistake. */
export function matchNames<X extends { name: string; aliases?: string[] }>(typed: string, all: X[]): X[] {
  const t = plain(typed).replace(/ /g, "");
  if (t.length < 2) return [];
  const names = (x: X) => [x.name, ...(x.aliases ?? [])].map((n) => plain(n).replace(/ /g, ""));
  const same = all.filter((x) => names(x).includes(t));
  if (same.length) return same;
  const part = all.filter((x) => names(x).some((n) => (t.length >= 3 && n.includes(t)) || (n.length >= 4 && t.includes(n))));
  if (part.length) return part;
  return all.filter((x) => names(x).some((n) => distance(n, t) <= Math.floor(Math.min(n.length, t.length) / 5)));
}
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
