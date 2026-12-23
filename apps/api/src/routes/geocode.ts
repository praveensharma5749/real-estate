import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Deps } from "../deps.js";
import { requireUser } from "../auth.js";
import { km, type GeoPoint } from "../geocode.js";

const MAX_KM_FROM_CITY = 50;
const LOOKUP_BUDGET_MS = 5000;
const Q = z.object({
  localityId: z.coerce.number().int().positive(),
  address: z.string().trim().max(300).optional(),
  subLocality: z.string().trim().max(120).optional(),
  pin: z.string().trim().max(6).optional(),
});

/** LST-018: best pin for the typed address — the full address, else the locality; never more than 50 km from the city. */
export async function geocodeRoutes(app: FastifyInstance, d: Deps) {
  app.get("/geocode", { preHandler: requireUser }, async (req, reply) => {
    const q = Q.parse(req.query);
    const [place] = await d.sql`select l.name as locality, c.name as city, s.name as state, c.centre_lat, c.centre_lng
      from localities l join cities c on c.id = l.city_id join states s on s.id = c.state_id where l.id = ${q.localityId}`;
    if (!place) return reply.code(400).send({ errors: [{ field: "localityId", message: "Choose a locality" }] });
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
        const p = await Promise.race([d.geocoder.search(text), timeout]);
        if (p === "timeout") break;
        if (near(p)) return { pin: p, precision };
      } catch (e) {
        req.log.warn({ err: e }, "geocoder failed");
      } finally { clearTimeout(timer); }
    }
    return { pin: null, precision: null };
  });
}
