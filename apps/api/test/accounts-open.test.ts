import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Meta } from "../src/meta.js";
import { brokerCity, clean, cookieOf, flatForSale, meta as getMeta, register, setup, upload, type Ctx } from "./helpers.js";

// CHG-014: no admin approval for accounts (AUTH-004); the admin only lists users (ADM-011)
let c: Ctx;
let m: Meta;
c = await setup();
beforeAll(async () => { m = await getMeta(c.app); });
beforeEach(async () => { await clean(c.sql); });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

const req = (method: "GET" | "POST", url: string, cookie: string, payload?: unknown) =>
  c.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload: payload as object });
async function admin() {
  return cookieOf(await c.app.inject({ method: "POST", url: "/api/v1/admin/auth/login", payload: { username: "admin", password: "12345678" } }));
}
const broker = async () => ({ role: "broker", broker: { agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityId: await brokerCity(c.sql), businessPhone: "9123456780" } });

/** Creates a complete flat with 3 photos and publishes it; returns the publish response. */
async function listAndPublish(cookie: string) {
  const r = await req("POST", "/listings", cookie, await flatForSale(m, c.sql));
  expect(r.statusCode).toBe(201);
  for (let i = 0; i < 3; i++) await upload(c.app, cookie, r.json().id);
  return req("POST", `/listings/${r.json().id}/publish`, cookie, {});
}

describe("AUTH-004 accounts can list at once", () => {
  it("AUTH-004 a new seller adds and publishes a property right after registering", async () => {
    const u = await register(c.app);
    const p = await listAndPublish(u.cookie);
    expect([p.statusCode, p.json().status]).toEqual([200, "active"]);
  });

  it("AUTH-004 a new broker can list at once too", async () => {
    const u = await register(c.app, await broker());
    const r = await req("POST", "/listings", u.cookie, { basic: { title: "Broker draft" } });
    expect(r.statusCode).toBe(201);
  });

  it("AUTH-004 an account left Pending or Not approved before CHG-014 can list", async () => {
    for (const status of ["pending", "rejected"]) {
      const u = await register(c.app);
      await c.sql`update users set approval_status = ${status}, approval_reason = 'old decision' where id = ${u.id}`;
      expect((await req("POST", "/listings", u.cookie, { basic: { title: "Old account" } })).statusCode).toBe(201);
    }
  });

  it("AUTH-004 the session carries no approval status", async () => {
    const u = await register(c.app);
    const user = (await req("GET", "/auth/session", u.cookie)).json().user;
    expect(user).not.toHaveProperty("approvalStatus");
    expect(user).not.toHaveProperty("approvalReason");
  });
});

describe("ADM-011 the admin lists users, with no approve or reject", () => {
  it("ADM-011 approve and reject are gone; the list has no status filter", async () => {
    const u = await register(c.app);
    const cookie = await admin();
    for (const what of ["approve", "reject"]) expect((await req("POST", `/admin/accounts/${u.id}/${what}`, cookie, { reason: "x" })).statusCode).toBe(404);
    const all = (await req("GET", "/admin/accounts", cookie)).json();
    expect(all.items.map((x: any) => x.id)).toEqual([u.id]);
    expect(all.items[0]).not.toHaveProperty("approvalStatus");
  });
});
