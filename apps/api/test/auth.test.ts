import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { brokerCity, clean, cookieOf, register, regBody, setup, type Ctx } from "./helpers.js";

let c: Ctx;
const post = (url: string, payload: unknown, cookie?: string) =>
  c.app.inject({ method: "POST", url: `/api/v1${url}`, payload: payload as object, headers: cookie ? { cookie } : {} });
const get = (url: string, cookie?: string) => c.app.inject({ method: "GET", url: `/api/v1${url}`, headers: cookie ? { cookie } : {} });

c = await setup();
beforeEach(async () => { await clean(c.sql); c.mails.length = 0; });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

describe("accounts", () => {
  it("AUTH-001 seller registers, consent recorded, logged in at once", async () => {
    const res = await post("/auth/register", regBody({ email: "priya@example.com", mobile: "9876543210" }));
    expect(res.statusCode).toBe(201);
    expect(res.json().user).toMatchObject({ role: "seller", fullName: "Priya Sharma", email: "priya@example.com", mobile: "9876543210" });
    const s = await get("/auth/session", cookieOf(res));
    expect(s.json().user.email).toBe("priya@example.com");
    const consents = await c.sql`select purpose from user_consents order by purpose`;
    expect(consents.map((x) => x.purpose)).toEqual(["age_18_plus", "terms_privacy"]);
  });

  it("AUTH-001 passwords differ / terms not accepted / under-18 → field errors", async () => {
    for (const [over, field] of [
      [{ confirmPassword: "other1234" }, "confirmPassword"],
      [{ acceptTerms: false }, "acceptTerms"],
      [{ confirmAdult: false }, "confirmAdult"],
    ] as const) {
      const res = await post("/auth/register", regBody(over));
      expect(res.statusCode).toBe(400);
      expect(res.json().errors.map((e: any) => e.field)).toContain(field);
    }
  });

  it("AUTH-002 broker registers with business profile; RERA and business email optional", async () => {
    const cityId = await brokerCity(c.sql);
    const res = await post("/auth/register", regBody({ role: "broker",
      broker: { agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityId, businessPhone: "9123456780" } }));
    expect(res.statusCode).toBe(201);
    const [bp] = await c.sql`select agency_name, rera_agent_number from broker_profiles`;
    expect(bp).toMatchObject({ agencyName: "Pink City Realty", reraAgentNumber: null });
  });

  it("AUTH-002 broker without agency name is refused", async () => {
    const res = await post("/auth/register", regBody({ role: "broker" }));
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toContainEqual({ field: "broker.agencyName", message: "Agency or company name is required" });
  });

  it("AUTH-003 duplicate email (any case) or mobile says which is taken", async () => {
    await post("/auth/register", regBody({ email: "dup@example.com", mobile: "9000000001" }));
    const e = await post("/auth/register", regBody({ email: "DUP@Example.com" }));
    expect(e.statusCode).toBe(409);
    expect(e.json().errors[0].field).toBe("email");
    const m = await post("/auth/register", regBody({ mobile: "+91 90000 00001" }));
    expect(m.statusCode).toBe(409);
    expect(m.json().errors[0].field).toBe("mobile");
  });

  it("AUTH-003 weak passwords refused; only a salted hash is stored", async () => {
    for (const p of ["password", "12345678"]) {
      const res = await post("/auth/register", regBody({ password: p, confirmPassword: p }));
      expect(res.statusCode).toBe(400);
    }
    await post("/auth/register", regBody({ email: "hash@example.com" }));
    const [u] = await c.sql`select password_hash from users where email = 'hash@example.com'`;
    expect(u.passwordHash).toMatch(/^scrypt\$/);
    expect(u.passwordHash).not.toContain("secret123");
  });

  it("AUTH-004 no pending state: a new user can create a listing at once", async () => {
    const { cookie } = await register(c.app);
    const res = await post("/listings", { basic: { title: "First flat" } }, cookie);
    expect(res.statusCode).toBe(201);
  });

  it("AUTH-005 login by email or mobile (+91 format); same message for wrong password and unknown user", async () => {
    await post("/auth/register", regBody({ email: "log@example.com", mobile: "9876543210" }));
    expect((await post("/auth/login", { identifier: "LOG@example.com", password: "secret123" })).statusCode).toBe(200);
    expect((await post("/auth/login", { identifier: "+91 98765 43210", password: "secret123" })).statusCode).toBe(200);
    const bad = await post("/auth/login", { identifier: "log@example.com", password: "wrong1234" });
    const unknown = await post("/auth/login", { identifier: "nobody@example.com", password: "wrong1234" });
    expect(bad.statusCode).toBe(401);
    expect(bad.json().error).toBe("Email/mobile or password is incorrect");
    expect(unknown.json().error).toBe("Email/mobile or password is incorrect");
  });

  it("AUTH-006 10 failures in 15 minutes lock the account even with the right password", async () => {
    await post("/auth/register", regBody({ email: "lock@example.com" }));
    for (let i = 0; i < 10; i++) await post("/auth/login", { identifier: "lock@example.com", password: "wrong1234" });
    const res = await post("/auth/login", { identifier: "lock@example.com", password: "secret123" });
    expect(res.statusCode).toBe(429);
  });

  it("AUTH-007 reset link works once within 30 minutes; unknown email sends nothing", async () => {
    const { cookie } = await register(c.app, { email: "reset@example.com" });
    const unknown = await post("/auth/forgot-password", { email: "ghost@example.com" });
    expect(unknown.statusCode).toBe(200);
    expect(c.mails).toHaveLength(0);
    const known = await post("/auth/forgot-password", { email: "reset@example.com" });
    expect(known.json()).toEqual(unknown.json());
    expect(c.mails).toHaveLength(1);
    const token = c.mails[0].text.match(/token=([A-Za-z0-9_-]+)/)![1];
    const ok = await post("/auth/reset-password", { token, password: "newpass123", confirmPassword: "newpass123" });
    expect(ok.statusCode).toBe(200);
    const again = await post("/auth/reset-password", { token, password: "other1234", confirmPassword: "other1234" });
    expect(again.statusCode).toBe(400);
    expect(again.json().error).toBe("This link has expired. Request a new one.");
    expect((await post("/auth/login", { identifier: "reset@example.com", password: "newpass123" })).statusCode).toBe(200);
    // AUTH-008: the old session ended
    expect((await get("/me", cookie)).statusCode).toBe(401);
  });

  it("AUTH-007 expired link is refused", async () => {
    await register(c.app, { email: "exp@example.com" });
    await post("/auth/forgot-password", { email: "exp@example.com" });
    const token = c.mails[0].text.match(/token=([A-Za-z0-9_-]+)/)![1];
    await c.sql`update password_reset_tokens set expires_at = now() - interval '1 minute'`;
    const res = await post("/auth/reset-password", { token, password: "newpass123", confirmPassword: "newpass123" });
    expect(res.json().error).toBe("This link has expired. Request a new one.");
  });

  it("AUTH-008 changing the password ends the other device's session, keeps this one", async () => {
    const { cookie: a, body } = await register(c.app);
    const b = cookieOf(await post("/auth/login", { identifier: body.email, password: "secret123" }));
    const res = await post("/me/password", { currentPassword: "secret123", password: "newpass123", confirmPassword: "newpass123" }, a);
    expect(res.statusCode).toBe(200);
    expect((await get("/me", a)).statusCode).toBe(200);
    expect((await get("/me", b)).statusCode).toBe(401);
  });

  it("AUTH-009 session is 7 days, 30 with remember-me; logout ends it", async () => {
    const { body } = await register(c.app);
    const short = await post("/auth/login", { identifier: body.email, password: "secret123" });
    const long = await post("/auth/login", { identifier: body.email, password: "secret123", remember: true });
    expect(String(short.headers["set-cookie"])).toMatch(/Max-Age=604800/);
    expect(String(long.headers["set-cookie"])).toMatch(/Max-Age=2592000/);
    expect(String(long.headers["set-cookie"])).toMatch(/HttpOnly/);
    const ck = cookieOf(long);
    await post("/auth/logout", {}, ck);
    expect((await get("/me", ck)).statusCode).toBe(401);
  });

  it("AUTH-010 protected APIs answer 401 without a session", async () => {
    for (const u of ["/me", "/dashboard", "/listings"]) expect((await get(u)).statusCode).toBe(401);
    expect((await post("/listings", {})).statusCode).toBe(401);
    expect((await get("/auth/session")).json()).toEqual({ user: null });
  });
});

describe("profile", () => {
  it("PRF-001 broker updates business details; mobile used by someone else is refused", async () => {
    const cityId = await brokerCity(c.sql);
    const broker = { agencyName: "Old Name", businessAddress: "1 Old Road, Jaipur", cityId, businessPhone: "9123456780" };
    const { cookie, body } = await register(c.app, { role: "broker", broker });
    const other = await register(c.app);
    const res = await c.app.inject({ method: "PATCH", url: "/api/v1/me", headers: { cookie },
      payload: { fullName: "Ravi Kumar", mobile: body.mobile, broker: { ...broker, agencyName: "New Name", businessAddress: "22 New Road, Jaipur" } } });
    expect(res.statusCode).toBe(200);
    const me = (await get("/me", cookie)).json();
    expect(me.user.fullName).toBe("Ravi Kumar");
    expect(me.broker).toMatchObject({ agencyName: "New Name", businessAddress: "22 New Road, Jaipur" });
    const dup = await c.app.inject({ method: "PATCH", url: "/api/v1/me", headers: { cookie },
      payload: { fullName: "Ravi Kumar", mobile: other.body.mobile, broker } });
    expect(dup.statusCode).toBe(409);
  });

  it("PRF-002 change email needs the right current password", async () => {
    const { cookie } = await register(c.app);
    const bad = await post("/me/email", { email: "new@example.com", currentPassword: "wrong1234" }, cookie);
    expect(bad.statusCode).toBe(400);
    expect((await get("/me", cookie)).json().user.email).not.toBe("new@example.com");
    const ok = await post("/me/email", { email: "new@example.com", currentPassword: "secret123" }, cookie);
    expect(ok.statusCode).toBe(200);
    expect((await get("/me", cookie)).json().user.email).toBe("new@example.com");
  });

  it("PRF-003 change password with wrong current password is refused", async () => {
    const { cookie } = await register(c.app);
    const res = await post("/me/password", { currentPassword: "nope12345", password: "newpass123", confirmPassword: "newpass123" }, cookie);
    expect(res.statusCode).toBe(400);
  });

  it("PRF-004 delete account removes listings and files and logs out", async () => {
    const { cookie, id } = await register(c.app);
    await post("/listings", { basic: { title: "To be deleted" } }, cookie);
    c.store.files.set("listing-images/x", Buffer.from("x"));
    await c.sql`insert into listing_images (listing_id, path, thumb_path, width, height, bytes)
      select id, 'x', 'x', 1, 1, 1 from listings where user_id = ${id}`;
    const bad = await post("/me/delete", { currentPassword: "secret123", confirm: "nope" }, cookie);
    expect(bad.statusCode).toBe(400);
    const res = await post("/me/delete", { currentPassword: "secret123", confirm: "DELETE" }, cookie);
    expect(res.statusCode).toBe(200);
    expect(await c.sql`select 1 from users where id = ${id}`).toHaveLength(0);
    expect(await c.sql`select 1 from listings`).toHaveLength(0);
    expect(c.store.files.has("listing-images/x")).toBe(false);
    expect((await get("/me", cookie)).statusCode).toBe(401);
  });
});

describe("review fixes", () => {
  it("AUTH-006 10 failures from one IP in 15 minutes block further attempts from that IP", async () => {
    await post("/auth/register", regBody({ email: "ipuser@example.com" }));
    for (let i = 0; i < 10; i++) await post("/auth/login", { identifier: `nobody${i}@example.com`, password: "wrong1234" });
    expect((await post("/auth/login", { identifier: "ipuser@example.com", password: "secret123" })).statusCode).toBe(429);
  });

  it("AUTH-007 a reset makes the user's other outstanding links stop working", async () => {
    await register(c.app, { email: "two@example.com" });
    await post("/auth/forgot-password", { email: "two@example.com" });
    await post("/auth/forgot-password", { email: "two@example.com" });
    const [a, b] = c.mails.map((m) => m.text.match(/token=([A-Za-z0-9_-]+)/)![1]);
    expect((await post("/auth/reset-password", { token: b, password: "newpass123", confirmPassword: "newpass123" })).statusCode).toBe(200);
    const old = await post("/auth/reset-password", { token: a, password: "other1234", confirmPassword: "other1234" });
    expect(old.json().error).toBe("This link has expired. Request a new one.");
  });

  it("AUTH-007 the answer is the same even if the email cannot be sent", async () => {
    await register(c.app, { email: "smtp@example.com" });
    c.mail.fail = true;
    try {
      const known = await post("/auth/forgot-password", { email: "smtp@example.com" });
      const unknown = await post("/auth/forgot-password", { email: "ghost2@example.com" });
      expect(known.statusCode).toBe(200);
      expect(known.json()).toEqual(unknown.json());
    } finally { c.mail.fail = false; }
  });

  it("AUTH-002 PRF-001 an unknown city is a field error, not a server error", async () => {
    const broker = { agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityId: 999999, businessPhone: "9123456780" };
    const r = await post("/auth/register", regBody({ role: "broker", broker }));
    expect(r.statusCode).toBe(400);
    expect(r.json().errors[0].field).toBe("broker.cityId");
    const { cookie, body } = await register(c.app, { role: "broker", broker: { ...broker, cityId: await brokerCity(c.sql) } });
    const p = await c.app.inject({ method: "PATCH", url: "/api/v1/me", headers: { cookie }, payload: { fullName: "Ravi", mobile: body.mobile, broker } });
    expect(p.statusCode).toBe(400);
    expect(p.json().errors[0].field).toBe("broker.cityId");
  });
});
