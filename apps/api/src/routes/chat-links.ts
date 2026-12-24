import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Deps } from "../deps.js";
import { createSession, requireUser, setSessionCookie, sha256 } from "../auth.js";
import { publicUser } from "./auth.js";

const Token = z.object({ token: z.string().min(20).max(100) });
const EXPIRED = "This link has expired. Type login in the chat for a new one.";
const CONNECT_EXPIRED = "This link has expired. Start again in the chat.";
const WRONG_ACCOUNT = "This link is for a different account. Sign in with the account that has this mobile number.";

/** One-time links the bot sends (CAC-004, CAC-005). Opening one changes nothing; only pressing the button does. */
export async function chatLinkRoutes(app: FastifyInstance, d: Deps) {
  // CAC-005
  app.post("/auth/link/redeem", async (req, reply) => {
    const { token } = Token.parse(req.body);
    const [l] = await d.sql`update chat_links set used_at = now()
      where token_hash = ${sha256(token)} and kind = 'login' and used_at is null and expires_at > now() returning user_id`;
    if (!l) return reply.code(400).send({ error: EXPIRED });
    const s = await createSession(d.sql, l.userId, false);
    setSessionCookie(reply, s.sid, s.maxAge, d.config.production);
    return { user: await publicUser(d.sql, l.userId) };
  });

  // CAC-004: which chat is asking, then the signed-in owner's yes
  app.get("/me/link-chat", { preHandler: requireUser }, async (req, reply) => {
    const { token } = Token.parse(req.query);
    const [l] = await d.sql`select x.user_id, c.phone, c.profile_name from chat_links x join wa_contacts c on c.id = x.contact_id
      where x.token_hash = ${sha256(token)} and x.kind = 'connect' and x.used_at is null and x.expires_at > now()`;
    if (!l) return reply.code(400).send({ error: CONNECT_EXPIRED });
    if (l.userId !== req.user!.id) return reply.code(403).send({ error: WRONG_ACCOUNT });
    return { name: l.profileName, numberEnd: l.phone?.slice(-4) ?? null };
  });
  app.post("/me/link-chat", { preHandler: requireUser }, async (req, reply) => {
    const { token } = Token.parse(req.body);
    const ok = await d.sql.begin(async (tx) => {
      const [l] = await tx`update chat_links set used_at = now() where token_hash = ${sha256(token)} and kind = 'connect'
        and user_id = ${req.user!.id} and used_at is null and expires_at > now() returning contact_id`;
      if (!l) return false;
      await tx`update wa_contacts set user_id = null where user_id = ${req.user!.id}`;      // one chat per account: the newest
      await tx`update wa_contacts set user_id = ${req.user!.id} where id = ${l.contactId}`;
      await tx`update users set mobile_verified_at = now() where id = ${req.user!.id}`;
      return true;
    });
    if (!ok) return reply.code(400).send({ error: CONNECT_EXPIRED });
    return { ok: true };
  });
}
