import type { FastifyInstance } from "fastify";
import { ChangeEmail, ChangePassword, DeleteAccount, UpdateProfile } from "@re/shared";
import type { Deps } from "../deps.js";
import { SESSION_COOKIE, hashPassword, requireUser, verifyPassword } from "../auth.js";
import { BUCKET_DOCS, BUCKET_IMAGES } from "../storage.js";
import { NO_CITY, cityExists, publicUser, takenErrors } from "./auth.js";

const WRONG = { errors: [{ field: "currentPassword", message: "Current password is incorrect" }] };

export async function meRoutes(app: FastifyInstance, d: Deps) {
  const checkPassword = async (userId: number, pw: string) => {
    const [u] = await d.sql`select password_hash from users where id = ${userId}`;
    return u && verifyPassword(pw, u.passwordHash);
  };

  app.get("/me", { preHandler: requireUser }, async (req) => {
    const [broker] = await d.sql`select b.agency_name, b.business_address, b.city_id, c.name as city_name, c.state_id,
        b.business_phone, b.business_email, b.rera_agent_number
      from broker_profiles b left join cities c on c.id = b.city_id where b.user_id = ${req.user!.id}`;
    return { user: await publicUser(d.sql, req.user!.id), broker: broker ?? null };
  });

  // PRF-001
  app.patch("/me", { preHandler: requireUser }, async (req, reply) => {
    const u = req.user!;
    const b = UpdateProfile.parse(req.body);
    if (u.role === "broker" && !b.broker)
      return reply.code(400).send({ errors: [{ field: "broker.agencyName", message: "Agency or company name is required" }] });
    if (b.broker && !(await cityExists(d.sql, b.broker.cityId))) return reply.code(400).send({ errors: [NO_CITY] });
    const taken = await takenErrors(d.sql, { mobile: b.mobile }, u.id);
    if (taken.length) return reply.code(409).send({ errors: taken });
    await d.sql.begin(async (tx) => {
      await tx`update users set full_name = ${b.fullName}, mobile = ${b.mobile} where id = ${u.id}`;
      if (u.role === "broker" && b.broker) {
        const x = b.broker;
        await tx`insert into broker_profiles (user_id, agency_name, business_address, city_id, business_phone, business_email, rera_agent_number)
          values (${u.id}, ${x.agencyName}, ${x.businessAddress}, ${x.cityId}, ${x.businessPhone}, ${x.businessEmail ?? null}, ${x.reraAgentNumber ?? null})
          on conflict (user_id) do update set agency_name = excluded.agency_name, business_address = excluded.business_address,
            city_id = excluded.city_id, business_phone = excluded.business_phone, business_email = excluded.business_email,
            rera_agent_number = excluded.rera_agent_number`;
      }
    });
    return { user: await publicUser(d.sql, u.id) };
  });

  // PRF-002
  app.post("/me/email", { preHandler: requireUser }, async (req, reply) => {
    const b = ChangeEmail.parse(req.body);
    if (!(await checkPassword(req.user!.id, b.currentPassword))) return reply.code(400).send(WRONG);
    const taken = await takenErrors(d.sql, { email: b.email }, req.user!.id);
    if (taken.length) return reply.code(409).send({ errors: taken });
    await d.sql`update users set email = ${b.email} where id = ${req.user!.id}`;
    return { user: await publicUser(d.sql, req.user!.id) };
  });

  // PRF-003, AUTH-008
  app.post("/me/password", { preHandler: requireUser }, async (req, reply) => {
    const b = ChangePassword.parse(req.body);
    const u = req.user!;
    if (!(await checkPassword(u.id, b.currentPassword))) return reply.code(400).send(WRONG);
    const hash = await hashPassword(b.password);
    await d.sql.begin(async (tx) => {
      await tx`update users set password_hash = ${hash} where id = ${u.id}`;
      await tx`delete from sessions where user_id = ${u.id} and id_hash <> ${u.sessionHash}`;
    });
    return { ok: true };
  });

  // PRF-004
  app.post("/me/delete", { preHandler: requireUser }, async (req, reply) => {
    const b = DeleteAccount.parse(req.body);
    const u = req.user!;
    if (!(await checkPassword(u.id, b.currentPassword))) return reply.code(400).send(WRONG);
    const imgs = await d.sql`select i.path, i.thumb_path from listing_images i join listings l on l.id = i.listing_id where l.user_id = ${u.id}`;
    const docs = await d.sql`select x.path from listing_documents x join listings l on l.id = x.listing_id where l.user_id = ${u.id}`;
    await d.sql`delete from users where id = ${u.id}`;   // cascades to sessions, listings and all their rows
    await d.store.remove(BUCKET_IMAGES, imgs.flatMap((i) => [i.path, i.thumbPath]));
    await d.store.remove(BUCKET_DOCS, docs.map((x) => x.path));
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });
}
