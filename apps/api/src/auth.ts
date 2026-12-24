import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Sql } from "./db.js";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, KEYLEN = 64;
export const SESSION_COOKIE = "sid";
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** AUTH-003: salted scrypt hash; the password itself is never stored. */
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}
export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, key] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(key, "base64");
  const got = await scryptAsync(pw, Buffer.from(salt, "base64"), expected.length, { N: +n, r: +r, p: +p });
  return timingSafeEqual(expected, got);
}
/** Used when the account does not exist, so both cases take the same time. */
export const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

export interface SessionUser {
  id: number; role: "seller" | "broker"; fullName: string; email: string | null; mobile: string; sessionHash: string;
  approvalStatus: "pending" | "approved" | "rejected";   // AUTH-004 (CHG-006)
}

/** AUTH-009: 7 days, or 30 with "Keep me signed in". Only the hash of the id is stored. */
export async function createSession(sql: Sql, userId: number, remember: boolean): Promise<{ sid: string; maxAge: number }> {
  const sid = randomBytes(32).toString("base64url");
  const days = remember ? 30 : 7;
  await sql`insert into sessions (id_hash, user_id, expires_at) values (${sha256(sid)}, ${userId}, now() + make_interval(days => ${days}))`;
  return { sid, maxAge: days * 24 * 3600 };
}

export async function sessionUser(sql: Sql, sid: string | undefined): Promise<SessionUser | null> {
  if (!sid) return null;
  const h = sha256(sid);
  const [u] = await sql`select u.id, r.code as role, u.full_name, u.email, u.mobile, u.approval_status
    from sessions s join users u on u.id = s.user_id join roles r on r.id = u.role_id
    where s.id_hash = ${h} and s.expires_at > now()`;
  return u ? ({ ...(u as object), sessionHash: h } as SessionUser) : null;
}

export function setSessionCookie(reply: FastifyReply, sid: string, maxAge: number, secure: boolean) {
  reply.setCookie(SESSION_COOKIE, sid, { httpOnly: true, sameSite: "lax", path: "/", secure, maxAge });
}

declare module "fastify" { interface FastifyRequest { user: SessionUser | null } }

/** AUTH-010: every protected route. */
export async function requireUser(req: FastifyRequest, reply: FastifyReply) {
  if (!req.user) return reply.code(401).send({ error: "Please log in" });
}

// ---------- AUTH-006 failed-login limit ----------
export const MAX_FAILS = 10;
export async function tooManyFailures(sql: Sql, keys: string[]): Promise<boolean> {
  const [r] = await sql`select max(n)::int as n from (select count(*) as n from login_attempts
    where key = any(${keys}::text[]) and created_at > now() - interval '15 minutes' group by key) x`;
  return (r?.n ?? 0) >= MAX_FAILS;
}
export async function recordFailure(sql: Sql, keys: string[]) {
  for (const k of keys) await sql`insert into login_attempts (key) values (${k})`;
}
