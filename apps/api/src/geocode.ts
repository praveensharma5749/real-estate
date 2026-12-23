export interface GeoPoint { lat: number; lng: number }
/** Turns free-form address text into a point, or null when not found. Throws when the service fails. */
export interface Geocoder { search(q: string): Promise<GeoPoint | null> }

/**
 * LST-018 (ADR-0008): Nominatim search API. While developing this is OpenStreetMap's public server, whose rules
 * allow at most 1 request a second and ask for caching: requests are queued 1.1 s apart and answers cached.
 * Only the address text is sent; no user details.
 */
export function nominatimGeocoder(baseUrl: string): Geocoder {
  const cache = new Map<string, GeoPoint | null>();
  let queue: Promise<unknown> = Promise.resolve();
  let last = 0;
  return {
    async search(q) {
      if (cache.has(q)) return cache.get(q)!;
      const run = queue.then(async () => {
        const wait = last + 1100 - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        last = Date.now();
        const url = `${baseUrl.replace(/\/$/, "")}/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
        const res = await fetch(url, { headers: { "user-agent": "RealEstateIQ/0.1 (development)", "accept-language": "en" }, signal: AbortSignal.timeout(5000) });
        if (!res.ok) throw new Error(`geocoder ${res.status}`);
        const [hit] = (await res.json()) as { lat: string; lon: string }[];
        return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
      });
      queue = run.catch(() => {});
      const p = await run;
      if (cache.size > 2000) cache.clear();
      cache.set(q, p);
      return p;
    },
  };
}

/** Distance in km between two points (haversine). */
export function km(a: GeoPoint, b: GeoPoint) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
