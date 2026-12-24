import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Meta } from "../src/meta.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/auth.js";
import { ensureAdmin } from "../src/routes/admin.js";
import {
  brokerCity, clean, cookieOf, flatForSale, jpeg, multipartBody, register, setup, testVideo, upload, uploadVideo, withXmp,
  meta as getMeta, type Ctx,
} from "./helpers.js";

let c: Ctx;
let m: Meta;
c = await setup();
beforeAll(async () => { m = await getMeta(c.app); });
beforeEach(async () => { await clean(c.sql); c.ai.verdict = "clear"; c.ai.calls.length = 0; c.ai.hold = undefined; });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, cookie: string, payload?: unknown) =>
  c.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload: payload as object });
const create = async (cookie: string, body: unknown) => {
  const r = await req("POST", "/listings", cookie, body);
  if (r.statusCode !== 201) throw new Error(`create ${r.statusCode} ${r.body}`);
  return r.json() as { id: number; ref: string };
};
const status = async (id: number) => (await c.sql`select s.code from listings l join listing_statuses s on s.id = l.status_id where l.id = ${id}`)[0].code;
/** A complete flat with 3 clear photos, not yet published. */
async function readyFlat(cookie: string, over: Parameters<typeof flatForSale>[2] = {}, address?: string, broker = false) {
  const body: any = await flatForSale(m, c.sql, over);
  if (address) body.location.address = address;
  if (broker) body.owner = { ownerName: "Ramesh Gupta", ownerMobile: "9812345670", ownerAuthorised: true };   // LST-012
  const l = await create(cookie, body);
  for (let i = 0; i < 3; i++) await upload(c.app, cookie, l.id);
  return l;
}
async function adminLogin(username = "admin", password = "12345678") {
  const r = await c.app.inject({ method: "POST", url: "/api/v1/admin/auth/login", payload: { username, password } });
  return { r, cookie: r.statusCode === 200 ? cookieOf(r) : "" };
}
const listing = async (cookie: string, id: number) => (await req("GET", `/listings/${id}`, cookie)).json();

describe("LST-019 property video", () => {
  it("LST-019 an MP4 is processed to a playable 720p MP4 with a poster; only the owner can fetch it", async () => {
    const { cookie } = await register(c.app);
    const other = await register(c.app);
    const { id } = await create(cookie, { basic: { title: "Video test listing" } });
    const up = await uploadVideo(c.app, cookie, id, await testVideo());
    expect(up.statusCode).toBe(201);
    expect(up.json().status).toBe("processing");
    const v = (await listing(cookie, id)).video;
    expect(v).toMatchObject({ status: "ready", aiStatus: "clear" });
    expect(v.durationSec).toBeCloseTo(3, 0);
    const file = await req("GET", `/videos/${v.id}`, cookie);
    expect(file.statusCode).toBe(200);
    expect(file.headers["content-type"]).toBe("video/mp4");
    const part = await c.app.inject({ method: "GET", url: `/api/v1/videos/${v.id}`, headers: { cookie, range: "bytes=0-99" } });
    expect(part.statusCode).toBe(206);
    expect(part.rawPayload.length).toBe(100);
    expect((await req("GET", `/videos/${v.id}/poster`, cookie)).headers["content-type"]).toBe("image/webp");
    expect((await req("GET", `/videos/${v.id}`, other.cookie)).statusCode).toBe(404);
    expect(c.ai.calls).toEqual([{ kind: "video", frames: 8 }]);
  });

  it("LST-019 limits: too long, not a video, a second video; removing allows a new one", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie, { basic: { title: "Video limits listing" } });
    const long = await uploadVideo(c.app, cookie, id, await testVideo({ seconds: 125, size: "64x48", rate: 1 }));
    expect(long.statusCode).toBe(400);
    expect(long.json().error).toBe("The video must be 2 minutes or shorter");
    const junk = await uploadVideo(c.app, cookie, id, Buffer.from("not a video at all".repeat(100)));
    expect(junk.statusCode).toBe(400);
    expect(junk.json().error).toBe("Videos must be MP4, MOV or WebM");
    expect((await uploadVideo(c.app, cookie, id, await testVideo({ ext: "webm" }), "w.webm", "video/webm")).statusCode).toBe(201);
    const second = await uploadVideo(c.app, cookie, id, await testVideo());
    expect(second.statusCode).toBe(400);
    expect(second.json().error).toBe("Remove the current video first");
    const files = c.store.files.size;
    expect((await req("DELETE", `/listings/${id}/video`, cookie)).statusCode).toBe(200);
    expect(c.store.files.size).toBe(files - 2);
    expect((await uploadVideo(c.app, cookie, id, await testVideo())).statusCode).toBe(201);
  });
});

describe("LST-020 AI check", () => {
  it("LST-020 a photo labelled by an AI tool is flagged at once, without asking Gemini", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie, { basic: { title: "AI label listing" } });
    const r = await upload(c.app, cookie, id, withXmp(await jpeg(), "<Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType>"));
    expect(r.statusCode).toBe(201);
    expect(r.json().aiStatus).toBe("flagged");
    const edited = await upload(c.app, cookie, id, withXmp(await jpeg(), "<Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType>"));
    const imgs = (await listing(cookie, id)).images;
    expect(imgs.map((i: any) => i.aiReason)).toEqual(["This file is labelled as AI-generated", "This file is labelled as edited with AI"]);
    expect(edited.json().aiStatus).toBe("flagged");
    expect(c.ai.calls).toEqual([]);
  });

  it("LST-020 Gemini's verdict is saved; a failed check is 'could not run' and counts as flagged", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie, { basic: { title: "Gemini listing" } });
    c.ai.verdict = "ai";
    await upload(c.app, cookie, id);
    c.ai.verdict = "fail";
    await upload(c.app, cookie, id);
    const imgs = (await listing(cookie, id)).images.slice(-2);
    expect(imgs[0]).toMatchObject({ aiStatus: "flagged", aiReason: "Possibly AI-generated: Too-perfect lighting and warped window frames" });
    expect(imgs[1]).toMatchObject({ aiStatus: "error", aiReason: "AI check could not run" });
  });

  it("LST-013 LST-020 a listing with a flagged photo is not published at once: reasons first, then In review", async () => {
    const { cookie } = await register(c.app);
    c.ai.verdict = "ai";
    const { id } = await readyFlat(cookie);
    const first = await req("POST", `/listings/${id}/publish`, cookie, {});
    expect(first.statusCode).toBe(200);
    expect(first.json().needsReview.reasons).toEqual([
      "Photo 1: possibly AI-generated: Too-perfect lighting and warped window frames",
      "Photo 2: possibly AI-generated: Too-perfect lighting and warped window frames",
      "Photo 3: possibly AI-generated: Too-perfect lighting and warped window frames",
    ]);
    expect(await status(id)).toBe("draft");
    const sent = await req("POST", `/listings/${id}/publish`, cookie, { confirm: true });
    expect(sent.json().status).toBe("in_review");
    expect(await status(id)).toBe("in_review");
    expect((await listing(cookie, id)).review.reasons).toHaveLength(3);
  });

  it("LST-013 clean listings still go live at once; checks still running refuse publishing", async () => {
    const { cookie } = await register(c.app);
    const { id } = await readyFlat(cookie);
    expect((await req("POST", `/listings/${id}/publish`, cookie, {})).json()).toEqual({ status: "active" });
    const two = await readyFlat(cookie, { locality: "Raja Park" });
    await c.sql`update listing_images set ai_status = 'pending' where listing_id = ${two.id}`;
    const r = await req("POST", `/listings/${two.id}/publish`, cookie, {});
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe("Photo and video checks are still running. Try again in a minute.");
  });

  it("LST-020 a flagged photo added to an Active listing moves it to In review", async () => {
    const { cookie } = await register(c.app);
    const { id } = await readyFlat(cookie);
    await req("POST", `/listings/${id}/publish`, cookie, {});
    c.ai.verdict = "ai";
    await upload(c.app, cookie, id);
    expect(await status(id)).toBe("in_review");
    expect((await listing(cookie, id)).review.reasons).toEqual(["Photo 4: possibly AI-generated: Too-perfect lighting and warped window frames"]);
  });

  it("LST-020 a photo labelled as AI on an Active listing sends it to review at once, without waiting for other checks", async () => {
    const { cookie } = await register(c.app);
    const { id } = await readyFlat(cookie);
    await req("POST", `/listings/${id}/publish`, cookie, {});
    let release!: () => void;
    c.ai.hold = new Promise((r) => { release = r; });
    const send = (file: Buffer) => {
      const mp = multipartBody(file, "p.jpg", "image/jpeg");
      return c.app.inject({ method: "POST", url: `/api/v1/listings/${id}/images`, payload: mp.payload, headers: { ...mp.headers, cookie } });
    };
    try {
      await send(await jpeg());   // its Gemini check is held, so the check queue is busy
      const r = await send(withXmp(await jpeg(), "<Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType>"));
      expect(r.json().aiStatus).toBe("flagged");
      expect(await status(id)).toBe("in_review");
      expect((await listing(cookie, id)).review.reasons).toEqual(["Photo 5: this file is labelled as AI-generated"]);
    } finally { release(); await c.app.checks.idle(); }
  });

  it("LST-020 a flagged video on an Active listing moves it to In review", async () => {
    const { cookie } = await register(c.app);
    const { id } = await readyFlat(cookie);
    await req("POST", `/listings/${id}/publish`, cookie, {});
    c.ai.verdict = "ai";
    await uploadVideo(c.app, cookie, id, await testVideo());
    expect(await status(id)).toBe("in_review");
    expect((await listing(cookie, id)).review.reasons).toEqual(["Video: possibly AI-generated: Too-perfect lighting and warped window frames"]);
  });

  it("LST-020 seller replaces it: deleting a flagged photo before publishing removes the flag", async () => {
    const { cookie } = await register(c.app);
    const { id } = await readyFlat(cookie);
    c.ai.verdict = "ai";
    await upload(c.app, cookie, id);
    const flagged = (await listing(cookie, id)).images.find((i: any) => i.aiStatus === "flagged");
    expect((await req("DELETE", `/listings/${id}/images/${flagged.id}`, cookie)).statusCode).toBe(200);
    expect((await req("POST", `/listings/${id}/publish`, cookie, {})).json()).toEqual({ status: "active" });
  });
});

describe("LST-021 LST-022 same address on publish", () => {
  it("LST-021 another user's listing: only the names of differing details; nothing about the other listing", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const first = await readyFlat(a.cookie);
    await req("POST", `/listings/${first.id}/publish`, a.cookie, {});
    const body = await flatForSale(m, c.sql);
    body.location.address = "b 12,  AMRAPALI marg";          // same address, different writing
    body.pricing.salePrice = 5_200_000;
    body.details.floorNo = 3;
    const mine = await create(b.cookie, body);
    for (let i = 0; i < 3; i++) await upload(c.app, b.cookie, mine.id);
    const r = (await req("POST", `/listings/${mine.id}/publish`, b.cookie, {})).json();
    expect(r.needsReview.reasons).toEqual(["Possibly duplicate: another listing has this address"]);
    expect(r.needsReview.duplicates[0].rows.filter((x: any) => !x.same)).toEqual([{ label: "Price", same: false }, { label: "Floor number", same: false }]);
    expect(JSON.stringify(r)).not.toContain(first.ref);
  });

  it("LST-021 own listing: reference with old and new values; a different flat number is not a match", async () => {
    const { cookie } = await register(c.app);
    const first = await readyFlat(cookie);
    await req("POST", `/listings/${first.id}/publish`, cookie, {});
    const other = await readyFlat(cookie, {}, "B-14, Amrapali Marg");
    expect((await req("POST", `/listings/${other.id}/publish`, cookie, {})).json()).toEqual({ status: "active" });
    const body = await flatForSale(m, c.sql);
    body.pricing.salePrice = 4_800_000;
    const again = await create(cookie, body);
    for (let i = 0; i < 3; i++) await upload(c.app, cookie, again.id);
    const r = (await req("POST", `/listings/${again.id}/publish`, cookie, {})).json();
    expect(r.needsReview.duplicates).toEqual([expect.objectContaining({ own: true, ref: first.ref })]);
    expect(r.needsReview.duplicates[0].rows.filter((x: any) => !x.same)).toEqual([{ label: "Price", this: "₹48 lakh", other: "₹45 lakh", same: false }]);
  });

  it("LST-021 drafts are not compared, and a listing is never compared with itself", async () => {
    const { cookie } = await register(c.app);
    await create(cookie, await flatForSale(m, c.sql));                  // a draft at the same address
    const { id } = await readyFlat(cookie);
    expect((await req("POST", `/listings/${id}/publish`, cookie, {})).json()).toEqual({ status: "active" });
    await req("POST", `/listings/${id}/status`, cookie, { status: "inactive" });
    expect((await req("POST", `/listings/${id}/status`, cookie, { status: "active" })).json()).toEqual({ status: "active" });
  });

  it("MNG-004 LST-021 editing an Active listing onto another listing's address asks first, then goes to In review", async () => {
    const a = await register(c.app);
    const first = await readyFlat(a.cookie);
    await req("POST", `/listings/${first.id}/publish`, a.cookie, {});
    const second = await readyFlat(a.cookie, {}, "C-5, Gandhi Path");
    await req("POST", `/listings/${second.id}/publish`, a.cookie, {});
    const data = (await listing(a.cookie, second.id)).data;
    data.location.address = "B-12, Amrapali Marg";
    const asked = await req("PUT", `/listings/${second.id}`, a.cookie, data);
    expect(asked.statusCode).toBe(409);
    expect(asked.json().needsReview.reasons).toEqual([`Possibly duplicate: same address as your listing ${first.ref}`]);
    expect((await listing(a.cookie, second.id)).data.location.address).toBe("C-5, Gandhi Path");
    expect((await req("PUT", `/listings/${second.id}?confirm=1`, a.cookie, data)).statusCode).toBe(200);
    expect(await status(second.id)).toBe("in_review");
  });
});

describe("MNG-003 MNG-006 DSH-001 owner view of review", () => {
  it("MNG-003 an In review listing cannot be activated, deactivated or marked sold; it can be edited", async () => {
    const { cookie } = await register(c.app);
    c.ai.verdict = "ai";
    const { id } = await readyFlat(cookie);
    await req("POST", `/listings/${id}/publish`, cookie, { confirm: true });
    for (const s of ["active", "inactive", "sold"]) {
      const r = await req("POST", `/listings/${id}/status`, cookie, { status: s });
      expect(r.statusCode).toBe(400);
      expect(r.json().error).toBe("This listing is waiting for review");
    }
    const data = (await listing(cookie, id)).data;
    data.basic.title = "Edited while in review";
    expect((await req("PUT", `/listings/${id}`, cookie, data)).statusCode).toBe(200);
  });

  it("DSH-001 MNG-002 counts and filters include In review and Changes needed", async () => {
    const { cookie } = await register(c.app);
    c.ai.verdict = "ai";
    const one = await readyFlat(cookie);
    await req("POST", `/listings/${one.id}/publish`, cookie, { confirm: true });
    const two = await readyFlat(cookie, { locality: "Raja Park" });
    await req("POST", `/listings/${two.id}/publish`, cookie, { confirm: true });
    const { cookie: admin } = await adminLogin();
    await req("POST", `/admin/listings/${two.id}/reject`, admin, { reasons: ["Images or video look AI-generated"] });
    const d = (await req("GET", "/dashboard", cookie)).json();
    expect(d.counts).toMatchObject({ total: 2, inReview: 1, changesNeeded: 1 });
    const list = (await req("GET", "/listings?status=changes_needed", cookie)).json();
    expect(list.items.map((x: any) => x.id)).toEqual([two.id]);
    expect(list.items[0].reviewReasons).toEqual(["Images or video look AI-generated"]);
  });

  it("MNG-003 LST-021 activating an Inactive listing runs the same-address check again", async () => {
    const a = await register(c.app);
    const mine = await readyFlat(a.cookie);
    await req("POST", `/listings/${mine.id}/publish`, a.cookie, {});
    await req("POST", `/listings/${mine.id}/status`, a.cookie, { status: "inactive" });
    const b = await register(c.app);
    const theirs = await readyFlat(b.cookie);
    await req("POST", `/listings/${theirs.id}/publish`, b.cookie, { confirm: true });
    const r = (await req("POST", `/listings/${mine.id}/status`, a.cookie, { status: "active" })).json();
    expect(r.needsReview.reasons).toEqual(["Possibly duplicate: another listing has this address"]);
    expect(await status(mine.id)).toBe("inactive");
    expect((await req("POST", `/listings/${mine.id}/status`, a.cookie, { status: "active", confirm: true })).json().status).toBe("in_review");
  });

  it("MNG-006 A18 after approval the reasons are gone, and the same approved photo does not send it back to review", async () => {
    const { cookie } = await register(c.app);
    c.ai.verdict = "ai";
    const { id } = await readyFlat(cookie);
    await req("POST", `/listings/${id}/publish`, cookie, { confirm: true });
    const { cookie: admin } = await adminLogin();
    await req("POST", `/admin/listings/${id}/approve`, admin);
    const seen = await listing(cookie, id);
    expect(seen.status).toBe("active");
    expect(seen.review).toBeNull();
    expect((await req("GET", "/listings", cookie)).json().items[0].reviewReasons).toBeNull();
    await req("POST", `/listings/${id}/status`, cookie, { status: "inactive" });
    expect((await req("POST", `/listings/${id}/status`, cookie, { status: "active" })).json()).toEqual({ status: "active" });
    c.ai.verdict = "ai";
    await upload(c.app, cookie, id);   // a new flagged photo still does
    expect(await status(id)).toBe("in_review");
  });
});

describe("ADM-001 admin login", () => {
  it("ADM-001 admin / 12345678 signs in; a wrong password is refused; sessions are separate", async () => {
    const bad = await adminLogin("admin", "wrong-pass");
    expect(bad.r.statusCode).toBe(401);
    expect(bad.r.json().error).toBe("Username or password is incorrect");
    const { r, cookie } = await adminLogin();
    expect(r.statusCode).toBe(200);
    expect(cookie.startsWith("asid=")).toBe(true);
    expect((await req("GET", "/admin/auth/session", cookie)).json().admin.username).toBe("admin");
    expect((await req("GET", "/listings", cookie)).statusCode).toBe(401);
    const seller = await register(c.app);
    expect((await req("GET", "/admin/reviews", seller.cookie)).statusCode).toBe(401);
    await req("POST", "/admin/auth/logout", cookie);
    expect((await req("GET", "/admin/reviews", cookie)).statusCode).toBe(401);
  });

  it("ADM-001 10 wrong passwords lock the admin login", async () => {
    for (let i = 0; i < 10; i++) await adminLogin("admin", `wrong-${i}`);
    const r = await adminLogin();
    expect(r.r.statusCode).toBe(429);
  });

  it("ADM-001 every admin route refuses seller sessions and visitors", async () => {
    const seller = await register(c.app);
    const routes: ["GET" | "POST", string][] = [["GET", "/admin/reviews"], ["GET", "/admin/listings/1"], ["POST", "/admin/listings/1/approve"], ["POST", "/admin/listings/1/reject"],
      ["GET", "/admin/images/1"], ["GET", "/admin/videos/1"], ["GET", "/admin/videos/1/poster"], ["GET", "/admin/documents/1"]];
    for (const [method, url] of routes) {
      for (const cookie of [seller.cookie, ""]) expect([url, (await req(method, url, cookie, method === "POST" ? { reasons: ["Duplicate listing"] } : undefined)).statusCode]).toEqual([url, 401]);
    }
  });

  it("ADM-001 only the account in the settings can sign in; another admin account is switched off", async () => {
    await c.sql`insert into admins (username, password_hash) values ('old-admin', ${await hashPassword("12345678")})`;
    expect((await adminLogin("old-admin")).r.statusCode).toBe(200);
    await ensureAdmin({ sql: c.sql, config: loadConfig() } as any);
    expect((await adminLogin("old-admin")).r.statusCode).toBe(401);
    expect((await adminLogin()).r.statusCode).toBe(200);
  });

  it("ADM-001 production refuses the default admin password", () => {
    process.env.NODE_ENV = "production";
    try { expect(() => loadConfig()).toThrow(/ADMIN_PASSWORD/); }
    finally { process.env.NODE_ENV = "test"; }
  });
});

describe("ADM-002 ADM-003 ADM-004 review", () => {
  async function flaggedListing(over: Parameters<typeof flatForSale>[2] = {}, verdict: "ai" | "fail" = "ai") {
    const broker = await register(c.app, { role: "broker", broker: { agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityId: await brokerCity(c.sql), businessPhone: "9123456780" } });
    c.ai.verdict = verdict;
    const l = await readyFlat(broker.cookie, over, undefined, true);
    c.ai.verdict = "clear";
    await req("POST", `/listings/${l.id}/publish`, broker.cookie, { confirm: true });
    return { ...l, owner: broker };
  }

  it("ADM-002 the queue lists In review listings newest first (CHG-015) with reasons; the review page shows everything", async () => {
    const first = await flaggedListing();
    const second = await flaggedListing({ locality: "Raja Park" });
    const { cookie } = await adminLogin();
    const q = (await req("GET", "/admin/reviews", cookie)).json();
    expect(q.total).toBe(2);
    expect(q.items.map((x: any) => x.id)).toEqual([second.id, first.id]);   // latest submitted at the top
    expect(q.items[1]).toMatchObject({ ref: first.ref, ownerRole: "broker", cityName: "Jaipur", kinds: ["ai"] });
    const page = (await req("GET", `/admin/listings/${first.id}`, cookie)).json();
    expect(page.owner).toMatchObject({ role: "broker", agencyName: "Pink City Realty" });
    expect(page.images).toHaveLength(3);
    expect(page.images[0].aiStatus).toBe("flagged");
    expect(page.data.location.address).toBe("B-12, Amrapali Marg");
    expect(page.history.map((h: any) => h.action)).toEqual(["submitted"]);
    expect((await req("GET", `/admin/images/${page.images[0].id}`, cookie)).statusCode).toBe(200);
    expect((await req("GET", "/admin/reviews?reason=duplicate", cookie)).json().total).toBe(0);
  });

  it("ADM-002 same-address review shows both listings' values side by side", async () => {
    const seller = await register(c.app);
    const first = await readyFlat(seller.cookie);
    await req("POST", `/listings/${first.id}/publish`, seller.cookie, {});
    const broker = await register(c.app);
    const body = await flatForSale(m, c.sql);
    body.pricing.salePrice = 5_000_000;
    const dup = await create(broker.cookie, body);
    for (let i = 0; i < 3; i++) await upload(c.app, broker.cookie, dup.id);
    await req("POST", `/listings/${dup.id}/publish`, broker.cookie, { confirm: true });
    const { cookie } = await adminLogin();
    expect((await req("GET", "/admin/reviews?reason=duplicate", cookie)).json().total).toBe(1);
    const page = (await req("GET", `/admin/listings/${dup.id}`, cookie)).json();
    expect(page.duplicates).toEqual([expect.objectContaining({ id: first.id, ref: first.ref })]);
    expect(page.duplicates[0].rows.filter((x: any) => !x.same)).toEqual([{ label: "Price", this: "₹50 lakh", other: "₹45 lakh", same: false }]);
  });

  it("ADM-003 approve makes it Active; reject needs a reason and the owner sees it; history is kept", async () => {
    const one = await flaggedListing();
    const two = await flaggedListing({ locality: "Raja Park" });
    const { cookie } = await adminLogin();
    expect((await req("POST", `/admin/listings/${one.id}/approve`, cookie)).json()).toEqual({ status: "active" });
    expect(await status(one.id)).toBe("active");
    const again = await req("POST", `/admin/listings/${one.id}/approve`, cookie);
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe("This listing is no longer waiting for review");
    expect((await req("POST", `/admin/listings/${two.id}/reject`, cookie, { reasons: [] })).statusCode).toBe(400);
    const r = await req("POST", `/admin/listings/${two.id}/reject`, cookie, { reasons: ["Images are not correct"], note: "Photos show a different building." });
    expect(r.json()).toEqual({ status: "changes_needed" });
    const seen = await listing(two.owner.cookie, two.id);
    expect(seen.status).toBe("changes_needed");
    expect(seen.review).toMatchObject({ reasons: ["Images are not correct"], note: "Photos show a different building." });
    const back = await req("POST", `/listings/${two.id}/publish`, two.owner.cookie, { confirm: true });
    expect(back.json().status).toBe("in_review");
    const hist = (await req("GET", `/admin/listings/${two.id}`, cookie)).json().history;
    expect(hist.map((h: any) => [h.action, h.actor])).toEqual([["submitted", "owner"], ["rejected", "admin"], ["submitted", "owner"]]);
    expect(hist[2].reasons).toContain("Submitted again after changes");
  });

  it("ADM-003 a note alone is enough to send back; a decided listing cannot be sent back", async () => {
    const one = await flaggedListing();
    const { cookie } = await adminLogin();
    expect((await req("POST", `/admin/listings/${one.id}/reject`, cookie, { note: "Add the floor plan photo." })).json()).toEqual({ status: "changes_needed" });
    expect((await listing(one.owner.cookie, one.id)).review).toMatchObject({ reasons: [], note: "Add the floor plan photo." });
    const again = await req("POST", `/admin/listings/${one.id}/reject`, cookie, { reasons: ["Duplicate listing"] });
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe("This listing is no longer waiting for review");
  });

  it("ADM-002 Changes needed and Approved lists; the could-not-run filter; the video on the review page", async () => {
    const one = await flaggedListing();
    const two = await flaggedListing({ locality: "Raja Park" });
    const three = await flaggedListing({ locality: "Malviya Nagar" }, "fail");
    const { cookie } = await adminLogin();
    await req("POST", `/admin/listings/${one.id}/approve`, cookie);
    await req("POST", `/admin/listings/${two.id}/reject`, cookie, { reasons: ["Details look wrong"] });
    expect((await req("GET", "/admin/reviews?status=approved", cookie)).json().items.map((x: any) => x.id)).toEqual([one.id]);
    const back = (await req("GET", "/admin/reviews?status=changes_needed", cookie)).json().items;
    expect(back.map((x: any) => [x.id, x.reasons])).toEqual([[two.id, ["Details look wrong"]]]);
    expect((await req("GET", "/admin/reviews?reason=check_failed", cookie)).json().items.map((x: any) => x.id)).toEqual([three.id]);
    c.ai.verdict = "clear";
    await uploadVideo(c.app, three.owner.cookie, three.id, await testVideo());
    const page = (await req("GET", `/admin/listings/${three.id}`, cookie)).json();
    expect(page.video).toMatchObject({ status: "ready" });
    expect((await req("GET", `/admin/videos/${page.video.id}`, cookie)).headers["content-type"]).toBe("video/mp4");
  });
});
