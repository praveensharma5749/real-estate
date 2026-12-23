import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Meta } from "../src/meta.js";
import { brokerCity, clean, cookieOf, flatForSale, multipartBody, jpeg, meta as getMeta, register, setup, testVideo, uploadVideo, type Ctx } from "./helpers.js";

let c: Ctx;
let m: Meta;
c = await setup();
beforeAll(async () => { m = await getMeta(c.app); });
beforeEach(async () => { await clean(c.sql); });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, cookie: string, payload?: unknown) =>
  c.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload: payload as object });
async function admin() {
  const r = await c.app.inject({ method: "POST", url: "/api/v1/admin/auth/login", payload: { username: "admin", password: "12345678" } });
  return cookieOf(r);
}
const me = async (cookie: string) => (await req("GET", "/auth/session", cookie)).json().user;
const broker = { role: "broker", broker: { agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityId: 0, businessPhone: "9123456780", reraAgentNumber: "RAJ/A/2024/123" } };

describe("AUTH-004 ADM-005 new accounts wait for the admin", () => {
  it("AUTH-004 a new seller is logged in but Pending, and appears in the admin's Pending queue", async () => {
    const u = await register(c.app, {}, { pending: true });
    expect(await me(u.cookie)).toMatchObject({ id: u.id, approvalStatus: "pending", approvalReason: null });
    const q = (await req("GET", "/admin/accounts", await admin())).json();
    expect(q.total).toBe(1);
    expect(q.items[0]).toMatchObject({ id: u.id, role: "seller", fullName: u.body.fullName, email: u.body.email, mobile: u.body.mobile, approvalStatus: "pending" });
  });

  it("ADM-005 brokers show their business details; oldest first; other lists by status", async () => {
    const first = await register(c.app, {}, { pending: true });
    const b = await register(c.app, { ...broker, broker: { ...broker.broker, cityId: await brokerCity(c.sql) } }, { pending: true });
    await register(c.app);   // approved: not in Pending
    const cookie = await admin();
    const q = (await req("GET", "/admin/accounts?status=pending", cookie)).json();
    expect(q.items.map((x: any) => x.id)).toEqual([first.id, b.id]);
    expect(q.items[1]).toMatchObject({ role: "broker", agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityName: "Jaipur", businessPhone: "9123456780", reraAgentNumber: "RAJ/A/2024/123" });
    expect((await req("GET", "/admin/accounts?status=approved", cookie)).json().total).toBe(1);
    expect((await req("GET", "/admin/accounts?status=rejected", cookie)).json().total).toBe(0);
  });

  it("ADM-005 sellers and visitors cannot use the accounts queue", async () => {
    const u = await register(c.app);
    for (const [method, url] of [["GET", "/admin/accounts"], ["POST", "/admin/accounts/1/approve"], ["POST", "/admin/accounts/1/reject"]] as const)
      for (const cookie of [u.cookie, ""]) expect((await req(method, url, cookie, method === "POST" ? { reason: "x" } : undefined)).statusCode).toBe(401);
  });
});

describe("AUTH-011 a Pending or Not approved user can look but not change", () => {
  it("AUTH-011 Pending: viewing works; creating a listing is refused", async () => {
    const u = await register(c.app, {}, { pending: true });
    expect((await req("GET", "/dashboard", u.cookie)).statusCode).toBe(200);
    expect((await req("GET", "/listings", u.cookie)).statusCode).toBe(200);
    const r = await req("POST", "/listings", u.cookie, { basic: { title: "Not yet" } });
    expect(r.statusCode).toBe(403);
    expect(r.json().error).toBe("Your account is not approved yet");
  });

  it("AUTH-011 every change to an existing listing and every upload is refused while not approved; password change still works", async () => {
    const u = await register(c.app);
    const l = (await req("POST", "/listings", u.cookie, await flatForSale(m, c.sql))).json();
    await c.sql`update users set approval_status = 'pending' where id = ${u.id}`;   // A22: existing listings stay; owner cannot change them
    const img = multipartBody(await jpeg(), "p.jpg", "image/jpeg");
    const vid = multipartBody(await testVideo(), "v.mp4", "video/mp4");
    const tries = [
      await req("PUT", `/listings/${l.id}`, u.cookie, await flatForSale(m, c.sql)),
      await req("POST", `/listings/${l.id}/publish`, u.cookie, {}),
      await req("POST", `/listings/${l.id}/status`, u.cookie, { status: "inactive" }),
      await req("DELETE", `/listings/${l.id}`, u.cookie),
      await c.app.inject({ method: "POST", url: `/api/v1/listings/${l.id}/images`, payload: img.payload, headers: { ...img.headers, cookie: u.cookie } }),
      await c.app.inject({ method: "POST", url: `/api/v1/listings/${l.id}/video`, payload: vid.payload, headers: { ...vid.headers, cookie: u.cookie } }),
      await c.app.inject({ method: "POST", url: `/api/v1/listings/${l.id}/documents?typeId=1`, payload: img.payload, headers: { ...img.headers, cookie: u.cookie } }),
    ];
    expect(tries.map((t) => t.statusCode)).toEqual([403, 403, 403, 403, 403, 403, 403]);
    expect((await req("GET", `/listings/${l.id}`, u.cookie)).statusCode).toBe(200);
    expect((await c.sql`select count(*)::int as n from listings where id = ${l.id}`)[0].n).toBe(1);
    expect((await req("POST", "/me/password", u.cookie, { currentPassword: u.body.password, password: "newsecret456", confirmPassword: "newsecret456" })).statusCode).toBe(200);
  });
  it("AUTH-011 the block cannot be avoided by writing the address differently", async () => {
    const u = await register(c.app, {}, { pending: true });
    for (const url of ["/api/v1/%6Cistings", "/api/v1/%6cistings", "/api/%761/listings", "/%61pi/v1/listings", "/api/v1/listings?x=1"]) {
      const r = await c.app.inject({ method: "POST", url, headers: { cookie: u.cookie }, payload: { basic: { title: "Sneaky" } } });
      expect([url, r.statusCode]).toEqual([url, 403]);
    }
    expect((await c.sql`select count(*)::int as n from listings`)[0].n).toBe(0);
  });
});

describe("ADM-006 approve or reject an account", () => {
  it("ADM-006 approve: the user can use everything at once", async () => {
    const u = await register(c.app, {}, { pending: true });
    expect((await req("POST", `/admin/accounts/${u.id}/approve`, await admin())).json()).toEqual({ approvalStatus: "approved" });
    expect((await me(u.cookie)).approvalStatus).toBe("approved");
    expect((await req("POST", "/listings", u.cookie, { basic: { title: "Now allowed" } })).statusCode).toBe(201);
  });

  it("ADM-006 reject needs a reason; the user sees 'not approved' with it; the admin can approve later; history is kept", async () => {
    const u = await register(c.app, {}, { pending: true });
    const cookie = await admin();
    const none = await req("POST", `/admin/accounts/${u.id}/reject`, cookie, { reason: "  " });
    expect(none.statusCode).toBe(400);
    expect(none.json().errors[0]).toMatchObject({ field: "reason", message: "Write the reason the user will see" });
    expect((await req("POST", `/admin/accounts/${u.id}/reject`, cookie, { reason: "Mobile number could not be verified" })).json()).toEqual({ approvalStatus: "rejected" });
    expect(await me(u.cookie)).toMatchObject({ approvalStatus: "rejected", approvalReason: "Mobile number could not be verified" });
    const r = await req("POST", "/listings", u.cookie, { basic: { title: "No" } });
    expect([r.statusCode, r.json().error]).toEqual([403, "Your account is not approved"]);
    expect((await req("GET", "/admin/accounts?status=rejected", cookie)).json().items[0]).toMatchObject({ id: u.id, approvalReason: "Mobile number could not be verified" });
    await req("POST", `/admin/accounts/${u.id}/approve`, cookie);   // A23
    expect(await me(u.cookie)).toMatchObject({ approvalStatus: "approved", approvalReason: null });
    const hist = (await req("GET", "/admin/accounts?status=approved", cookie)).json().items[0].history;
    expect(hist.map((h: any) => [h.action, h.reason, h.adminUsername])).toEqual([["rejected", "Mobile number could not be verified", "admin"], ["approved", null, "admin"]]);
  });

  it("ADM-006 an approved account cannot be rejected; an unknown account is not found", async () => {
    const u = await register(c.app);
    const cookie = await admin();
    const r = await req("POST", `/admin/accounts/${u.id}/reject`, cookie, { reason: "Late" });
    expect([r.statusCode, r.json().error]).toEqual([409, "This account is not waiting for approval"]);
    expect((await req("POST", "/admin/accounts/99999/approve", cookie)).statusCode).toBe(404);
  });
});
