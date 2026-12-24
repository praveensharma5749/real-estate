import Fastify, { type FastifyBaseLogger } from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import { MAX_FILE_BYTES } from "@re/shared";
import { ZodError } from "zod";
import type { Deps } from "./deps.js";
import { FieldErrors } from "./listings.js";
import { SESSION_COOKIE, sessionUser } from "./auth.js";
import { authRoutes } from "./routes/auth.js";
import { meRoutes } from "./routes/me.js";
import { metaRoutes } from "./routes/meta.js";
import { listingRoutes } from "./routes/listings.js";
import { fileRoutes } from "./routes/files.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { geocodeRoutes } from "./routes/geocode.js";
import { ADMIN_COOKIE, adminRoutes, adminSession, ensureAdmin } from "./routes/admin.js";
import { createChecks, type Checks } from "./checks.js";
import type { AppDeps } from "./deps.js";
import type { Bot } from "./bot/runner.js";
import { chatLinkRoutes } from "./routes/chat-links.js";
import { whatsappRoutes } from "./routes/whatsapp.js";

declare module "fastify" { interface FastifyInstance { checks: Checks } }

export async function buildApp(d: Deps, opts: { logger?: boolean; bot?: (log: FastifyBaseLogger, app: AppDeps) => Bot } = {}) {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 1_000_000 });
  await app.register(cookie);
  // +1 byte so an over-limit file is seen as truncated and refused with a clear message
  await app.register(multipart, { limits: { fileSize: MAX_FILE_BYTES + 1, files: 1, fields: 5 } });

  app.decorateRequest("user", null);
  app.decorateRequest("admin", null);
  app.addHook("onRequest", async (req, reply) => {
    // The matched route, not the raw address: "/api/v1/%6Cistings" is decoded to the listings route by the router
    const route = req.routeOptions.url ?? "";
    req.user = await sessionUser(d.sql, req.cookies[SESSION_COOKIE]);
    req.admin = route.startsWith("/api/v1/admin") ? await adminSession(d.sql, req.cookies[ADMIN_COOKIE]) : null;
    // AUTH-011: until the admin approves the account, listings (and their files) can be looked at but not changed
    if (req.user && req.user.approvalStatus !== "approved" && req.method !== "GET" && req.method !== "HEAD" && route.startsWith("/api/v1/listings"))
      return reply.code(403).send({ error: req.user.approvalStatus === "rejected" ? "Your account is not approved" : "Your account is not approved yet" });
  });
  const ad: AppDeps = { ...d, checks: createChecks(d, app.log) };
  app.decorate("checks", ad.checks);
  // CHG-009: the chat bot, when it is set up
  const wa = d.config.whatsapp, bot = wa && opts.bot ? opts.bot(app.log, ad) : null;
  if (bot) ad.notifyUser = bot.notifyUser;
  await ensureAdmin(ad);

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof FieldErrors) return reply.code(400).send({ errors: err.errors });
    if (err instanceof ZodError)
      return reply.code(400).send({ errors: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })) });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    req.log.error(err);
    return reply.code(500).send({ error: "Something went wrong" });
  });

  await app.register(async (api) => {
    await authRoutes(api, ad);
    await meRoutes(api, ad);
    await metaRoutes(api, ad);
    await listingRoutes(api, ad);
    await fileRoutes(api, ad);
    await dashboardRoutes(api, ad);
    await geocodeRoutes(api, ad);
    await adminRoutes(api, ad);
    await chatLinkRoutes(api, ad);
  }, { prefix: "/api/v1" });
  if (wa && bot) await app.register((scope) => whatsappRoutes(scope, wa, bot));
  return app;
}
