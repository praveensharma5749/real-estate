import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { ForgotPassword, Login, Register, ResetPassword, normaliseMobile } from "@re/shared";
import type { Deps } from "../deps.js";
import type { Sql } from "../db.js";
import {
  DUMMY_HASH, SESSION_COOKIE, createSession, hashPassword, recordFailure, setSessionCookie, sha256, tooManyFailures, verifyPassword,
} from "../auth.js";

export const CONSENT_VERSION = "2026-12";
const BAD_LOGIN = "Email/mobile or password is incorrect";
const LINK_EXPIRED = "This link has expired. Request a new one.";
const SENT = { message: "If an account exists, we sent a link to reset your password." };

/** 409 with the field that is already used (AUTH-003, PRF-001). */
export async function takenErrors(sql: Sql, f: { email?: string; mobile?: string }, exceptUserId = 0) {
  const errors: { field: string; message: string }[] = [];
  if (f.email && (await sql`select 1 from users where email = ${f.email} and id <> ${exceptUserId}`).length)
    errors.push({ field: "email", message: "An account with this email already exists" });
  if (f.mobile && (await sql`select 1 from users where mobile = ${f.mobile} and id <> ${exceptUserId}`).length)
    errors.push({ field: "mobile", message: "An account with this mobile number already exists" });
  return errors;
}

export const NO_CITY = { field: "broker.cityId", message: "Choose the city" };
export const cityExists = async (sql: Sql, id: number) => (await sql`select 1 from cities where id = ${id} and is_active`).length > 0;

export async function publicUser(sql: Sql, id: number) {
  const [u] = await sql`select u.id, r.code as role, u.full_name, u.email, u.mobile, u.created_at, u.approval_status, u.approval_reason
    from users u join roles r on r.id = u.role_id where u.id = ${id}`;
  return u;
}

export async function authRoutes(app: FastifyInstance, d: Deps) {
  const secure = d.config.production;

  // AUTH-001..004
  app.post("/auth/register", async (req, reply) => {
    const b = Register.parse(req.body);
    if (b.broker && !(await cityExists(d.sql, b.broker.cityId))) return reply.code(400).send({ errors: [NO_CITY] });
    const taken = await takenErrors(d.sql, b);
    if (taken.length) return reply.code(409).send({ errors: taken });
    const hash = await hashPassword(b.password);
    const userId = await d.sql.begin(async (tx) => {
      const [u] = await tx`insert into users (role_id, full_name, email, mobile, password_hash)
        values ((select id from roles where code = ${b.role}), ${b.fullName}, ${b.email}, ${b.mobile}, ${hash}) returning id`;
      if (b.role === "broker" && b.broker) {
        const x = b.broker;
        await tx`insert into broker_profiles (user_id, agency_name, business_address, city_id, business_phone, business_email, rera_agent_number)
          values (${u.id}, ${x.agencyName}, ${x.businessAddress}, ${x.cityId}, ${x.businessPhone}, ${x.businessEmail ?? null}, ${x.reraAgentNumber ?? null})`;
      }
      await tx`insert into user_consents (user_id, purpose, version) values
        (${u.id}, 'terms_privacy', ${CONSENT_VERSION}), (${u.id}, 'age_18_plus', ${CONSENT_VERSION})`;
      return u.id as number;
    }).catch((e) => { if (e.code === "23505") return null; throw e; });   // lost a race to the same email/mobile
    if (!userId) return reply.code(409).send({ errors: await takenErrors(d.sql, b) });
    const s = await createSession(d.sql, userId, false);
    setSessionCookie(reply, s.sid, s.maxAge, secure);
    return reply.code(201).send({ user: await publicUser(d.sql, userId) });
  });

  // AUTH-005, AUTH-006, AUTH-009
  app.post("/auth/login", async (req, reply) => {
    const b = Login.parse(req.body);
    const isEmail = b.identifier.includes("@");
    const ident = isEmail ? b.identifier.toLowerCase() : normaliseMobile(b.identifier);
    const [u] = isEmail
      ? await d.sql`select id, password_hash from users where email = ${ident}`
      : await d.sql`select id, password_hash from users where mobile = ${ident}`;
    const keys = [u ? `user:${u.id}` : `id:${ident}`, `ip:${req.ip}`];
    if (await tooManyFailures(d.sql, keys))
      return reply.code(429).send({ error: "Too many failed attempts. Try again in 15 minutes or reset your password." });
    const ok = await verifyPassword(b.password, u?.passwordHash ?? DUMMY_HASH);
    if (!u || !ok) {
      await recordFailure(d.sql, keys);
      return reply.code(401).send({ error: BAD_LOGIN });
    }
    const s = await createSession(d.sql, u.id, b.remember === true);
    setSessionCookie(reply, s.sid, s.maxAge, secure);
    return { user: await publicUser(d.sql, u.id) };
  });

  app.post("/auth/logout", async (req, reply) => {
    const sid = req.cookies[SESSION_COOKIE];
    if (sid) await d.sql`delete from sessions where id_hash = ${sha256(sid)}`;
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/auth/session", async (req) => ({ user: req.user ? await publicUser(d.sql, req.user.id) : null }));

  // AUTH-007
  app.post("/auth/forgot-password", async (req) => {
    try { await sendReset(req); } catch (e) { req.log.error(e, "password reset email failed"); }
    return SENT;
  });

  async function sendReset(req: { body: unknown }) {
    const { email } = ForgotPassword.parse(req.body);
    const [u] = await d.sql`select id, full_name from users where email = ${email}`;
    if (u) {
      const token = randomBytes(32).toString("base64url");
      await d.sql`insert into password_reset_tokens (token_hash, user_id, expires_at)
        values (${sha256(token)}, ${u.id}, now() + interval '30 minutes')`;
      const link = `${d.config.webBaseUrl}/reset-password?token=${token}`;
      const first = String(u.fullName).split(" ")[0];
      await d.mailer.send({
        to: email,
        subject: "Reset your Real Estate IQ password",
        text: `Hi ${first},\n\nUse this link within 30 minutes to set a new password:\n${link}\n\nIf you did not ask for this, ignore this email; your password stays the same.`,
        html: `<p>Hi ${escapeHtml(first)},</p><p>Use this link within 30 minutes to set a new password:</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#0f5e57;color:#fff;border-radius:10px;text-decoration:none">Set a new password</a></p>
<p style="color:#667">If you did not ask for this, ignore this email; your password stays the same.</p>`,
      });
    }
  }

  app.post("/auth/reset-password", async (req, reply) => {
    const b = ResetPassword.parse(req.body);
    const hash = await hashPassword(b.password);
    const userId = await d.sql.begin(async (tx) => {
      const [t] = await tx`update password_reset_tokens set used_at = now()
        where token_hash = ${sha256(b.token)} and used_at is null and expires_at > now() returning user_id`;
      if (!t) return null;
      await tx`update password_reset_tokens set used_at = now() where user_id = ${t.userId} and used_at is null`;
      await tx`update users set password_hash = ${hash} where id = ${t.userId}`;
      await tx`delete from sessions where user_id = ${t.userId}`;           // AUTH-008
      await tx`delete from login_attempts where key = ${`user:${t.userId}`}`;
      return t.userId as number;
    });
    if (!userId) return reply.code(400).send({ error: LINK_EXPIRED });
    return { ok: true };
  });
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
