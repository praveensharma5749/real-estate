import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Deps } from "../deps.js";
import { loadMeta } from "../meta.js";

const Q = (k: string) => z.object({ [k]: z.coerce.number().int().positive() });

/** Reference data for forms (BR-002, LST-004). Public: it holds nothing personal. */
export async function metaRoutes(app: FastifyInstance, d: Deps) {
  app.get("/meta", async (_req, reply) => { reply.header("cache-control", "public, max-age=60"); return loadMeta(d.sql); });
  app.get("/meta/states", async (req) => {
    const { country } = Q("country").parse(req.query) as { country: number };
    return d.sql`select id, code, name from states where country_id = ${country} and is_active order by name`;
  });
  app.get("/meta/cities", async (req) => {
    const { state } = Q("state").parse(req.query) as { state: number };
    return d.sql`select id, name, centre_lat, centre_lng from cities where state_id = ${state} and is_active order by name`;
  });
  app.get("/meta/localities", async (req) => {
    const { city } = Q("city").parse(req.query) as { city: number };
    return d.sql`select id, name, aliases from localities where city_id = ${city} and is_active order by name`;
  });
}
