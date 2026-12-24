import type { FastifyBaseLogger } from "fastify";
import type { Sql } from "./db.js";

export interface GeoPoint { lat: number; lng: number }
/** Turns free-form address text into a point, or null when not found. Throws when the service fails. */
export interface Geocoder {
  search(q: string): Promise<GeoPoint | null>;
  /** The names around a point (area, suburb, city) and its PIN code (CLS-003). */
  reverse?(p: GeoPoint): Promise<{ names: string[]; pin?: string } | null>;
}

/**
 * LST-018 (ADR-0008): Nominatim search API. While developing this is OpenStreetMap's public server, whose rules
 * allow at most 1 request a second and ask for caching: requests are queued 1.1 s apart and answers cached.
 * Only the address text is sent; no user details.
 */
export function nominatimGeocoder(baseUrl: string): Geocoder {
  const cache = new Map<string, GeoPoint | null>();
  let queue: Promise<unknown> = Promise.resolve();
  let last = 0;
  /** One request at a time, 1.1 s apart. */
  function get(path: string): Promise<any> {
    const run = queue.then(async () => {
      const wait = last + 1100 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, { headers: { "user-agent": "RealEstateIQ/0.1 (development)", "accept-language": "en" }, signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`geocoder ${res.status}`);
      return res.json();
    });
    queue = run.catch(() => {});
    return run;
  }
  return {
    async search(q) {
      if (cache.has(q)) return cache.get(q)!;
      const [hit] = (await get(`/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`)) as { lat: string; lon: string }[];
      const p = hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
      if (cache.size > 2000) cache.clear();
      cache.set(q, p);
      return p;
    },
    async reverse(p) {
      const a = (await get(`/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${p.lat}&lon=${p.lng}`))?.address as Record<string, string> | undefined;
      if (!a) return null;
      const names = ["neighbourhood", "residential", "suburb", "quarter", "city_district", "village", "town", "city", "county", "state_district"].map((k) => a[k]).filter(Boolean);
      return { names, pin: /^[1-9]\d{5}$/.test(a.postcode ?? "") ? a.postcode : undefined };
    },
  };
}

const MAX_KM_FROM_CITY = 50;
const LOOKUP_BUDGET_MS = 5000;
/** LST-018: best pin for the typed address — the full address, else the locality; never more than 50 km from the city. Null: no such locality. */
export async function bestPin(sql: Sql, geocoder: Geocoder, q: { localityId: number; address?: string; subLocality?: string; pin?: string }, log: Pick<FastifyBaseLogger, "warn">):
  Promise<{ pin: GeoPoint | null; precision: "address" | "locality" | null } | null> {
  const [place] = await sql`select l.name as locality, c.name as city, s.name as state, c.centre_lat, c.centre_lng
    from localities l join cities c on c.id = l.city_id join states s on s.id = c.state_id where l.id = ${q.localityId}`;
  if (!place) return null;
  const centre: GeoPoint | null = place.centreLat != null ? { lat: Number(place.centreLat), lng: Number(place.centreLng) } : null;
  const near = (p: GeoPoint | null) => !!p && (!centre || km(p, centre) <= MAX_KM_FROM_CITY);

  const tries: [string, "address" | "locality"][] = [];
  if (q.address) tries.push([[q.address, q.subLocality, place.locality, place.city, place.state, q.pin, "India"].filter(Boolean).join(", "), "address"]);
  tries.push([[place.locality, place.city, place.state, "India"].join(", "), "locality"]);
  // LST-018: at most 5 s in all; a failed lookup moves on to the next one; the user can always drop the pin by hand.
  const deadline = Date.now() + LOOKUP_BUDGET_MS;
  for (const [text, precision] of tries) {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<"timeout">((r) => { timer = setTimeout(() => r("timeout"), Math.max(0, deadline - Date.now())); });
    try {
      const p = await Promise.race([geocoder.search(text), timeout]);
      if (p === "timeout") break;
      if (near(p)) return { pin: p, precision };
    } catch (e) {
      log.warn({ err: e }, "geocoder failed");
    } finally { clearTimeout(timer); }
  }
  return { pin: null, precision: null };
}

/** Distance in km between two points (haversine). */
export function km(a: GeoPoint, b: GeoPoint) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
