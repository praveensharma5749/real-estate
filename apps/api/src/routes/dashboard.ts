import type { FastifyInstance } from "fastify";
import type { Deps } from "../deps.js";
import { requireUser } from "../auth.js";
import { CARD, CARD_FROM } from "../listings.js";

/** DSH-001/002: counts and recent listings, own data only. */
export async function dashboardRoutes(app: FastifyInstance, d: Deps) {
  const sql = d.sql;
  app.get("/dashboard", { preHandler: requireUser }, async (req) => {
    const u = req.user!;
    const rows = await sql`select s.code, count(l.id)::int as n from listing_statuses s
      left join listings l on l.status_id = s.id and l.user_id = ${u.id} group by s.code`;
    const n = (c: string) => rows.find((r) => r.code === c)?.n ?? 0;
    const counts = { total: rows.reduce((a, r) => a + r.n, 0), active: n("active"), draft: n("draft"), inactive: n("inactive"), sold: n("sold"), rented: n("rented"), inReview: n("in_review"), changesNeeded: n("changes_needed") };
    const recent = await sql`select ${CARD(sql)} from ${CARD_FROM(sql)} where l.user_id = ${u.id} order by l.created_at desc, l.id desc limit 5`;
    return { firstName: u.fullName.split(" ")[0], role: u.role, counts, recent };
  });
}
