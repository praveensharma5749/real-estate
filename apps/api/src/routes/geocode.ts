import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Deps } from "../deps.js";
import { requireUser } from "../auth.js";
import { bestPin } from "../geocode.js";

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
    const r = await bestPin(d.sql, d.geocoder, q, req.log);
    return r ?? reply.code(400).send({ errors: [{ field: "localityId", message: "Choose a locality" }] });
  });
}
