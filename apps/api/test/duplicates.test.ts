import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Meta } from "../src/meta.js";
import { clean, cookieOf, flatForSale, jpeg, register, setup, upload, meta as getMeta, type Ctx } from "./helpers.js";

let c: Ctx;
let m: Meta;
c = await setup();
beforeAll(async () => { m = await getMeta(c.app); });
beforeEach(async () => { await clean(c.sql); c.ai.verdict = "clear"; });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

const req = (method: "GET" | "POST" | "PUT", url: string, cookie: string, payload?: unknown) =>
  c.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload: payload as object });
const status = async (id: number) => (await c.sql`select s.code from listings l join listing_statuses s on s.id = l.status_id where l.id = ${id}`)[0].code;
let photoSeed = 900_000;
/** A complete flat with 3 photos (pass `photos` seeds to reuse the same pictures), not yet published. */
async function flat(cookie: string, opts: { address?: string; price?: number; floor?: number; photos?: number[]; title?: string } = {}) {
  const body: any = await flatForSale(m, c.sql, { address: opts.address, title: opts.title });
  if (opts.price) body.pricing.salePrice = opts.price;
  if (opts.floor) body.details.floorNo = opts.floor;
  const r = await req("POST", "/listings", cookie, body);
  const l = r.json() as { id: number; ref: string };
  const seeds = opts.photos ?? [photoSeed++, photoSeed++, photoSeed++];
  for (const s of seeds) expect((await upload(c.app, cookie, l.id, await jpeg({ seed: s }))).statusCode).toBe(201);
  return { ...l, seeds };
}
const publish = async (cookie: string, id: number, confirm = false) => (await req("POST", `/listings/${id}/publish`, cookie, confirm ? { confirm: true } : {})).json();
async function admin() {
  const r = await c.app.inject({ method: "POST", url: "/api/v1/admin/auth/login", payload: { username: "admin", password: "12345678" } });
  return cookieOf(r);
}
const row = (rows: any[], label: string) => rows.find((x) => x.label === label);

describe("LST-022 own listing at the same address", () => {
  it("LST-022 LST-024 publishing is blocked; the owner compares both listings with values; confirm sends it to review tagged", async () => {
    const praveen = await register(c.app, { fullName: "Praveen Sharma" });
    const first = await flat(praveen.cookie);
    expect(await publish(praveen.cookie, first.id)).toEqual({ status: "active" });
    const again = await flat(praveen.cookie, { address: "b-12 amrapali MARG", price: 4_800_000 });
    const r = await publish(praveen.cookie, again.id);
    expect(r.status).toBe("draft");
    expect(r.needsReview.reasons).toEqual([`Possibly duplicate: same address as your listing ${first.ref}`]);
    expect(r.needsReview.ownDuplicate).toBe(true);
    expect(r.needsReview.duplicates).toHaveLength(1);
    const cmp = r.needsReview.duplicates[0];
    expect(cmp).toMatchObject({ own: true, id: first.id, ref: first.ref });
    expect(row(cmp.rows, "Price")).toEqual({ label: "Price", this: "₹48 lakh", other: "₹45 lakh", same: false });
    expect(row(cmp.rows, "Address")).toEqual({ label: "Address", this: "b-12 amrapali MARG", other: "B-12, Amrapali Marg", same: true });
    expect(row(cmp.rows, "Locality")).toMatchObject({ this: "Vaishali Nagar", same: true });
    expect(row(cmp.rows, "Bedrooms")).toMatchObject({ this: "3", other: "3", same: true });
    expect(await status(again.id)).toBe("draft");

    const done = await publish(praveen.cookie, again.id, true);
    expect(done.status).toBe("in_review");
    const view = (await req("GET", `/listings/${again.id}`, praveen.cookie)).json();
    expect(view.possibleDuplicate).toBe(true);
    expect(view.review.reasons).toEqual([`Possibly duplicate: same address as your listing ${first.ref}`]);
    const cards = (await req("GET", "/listings?status=in_review", praveen.cookie)).json();
    expect(cards.items[0].possibleDuplicate).toBe(true);
  });

  it("LST-022 A26 own Sold listings do not block; own Inactive ones do", async () => {
    const { cookie } = await register(c.app);
    const sold = await flat(cookie);
    await publish(cookie, sold.id);
    await req("POST", `/listings/${sold.id}/status`, cookie, { status: "sold" });
    const next = await flat(cookie);
    expect(await publish(cookie, next.id)).toEqual({ status: "active" });
    await req("POST", `/listings/${next.id}/status`, cookie, { status: "inactive" });
    const third = await flat(cookie);
    expect((await publish(cookie, third.id)).needsReview.ownDuplicate).toBe(true);
  });
});

describe("LST-021 LST-023 another user's listing", () => {
  it("LST-021 LST-024 same address: only Same / Different per row; nothing about the other listing", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const first = await flat(a.cookie);
    await publish(a.cookie, first.id);
    const mine = await flat(b.cookie, { price: 5_200_000, floor: 3 });
    const r = await publish(b.cookie, mine.id);
    expect(r.needsReview.reasons).toEqual(["Possibly duplicate: another listing has this address"]);
    expect(r.needsReview.ownDuplicate).toBe(false);
    const cmp = r.needsReview.duplicates[0];
    expect(Object.keys(cmp).sort()).toEqual(["own", "rows"]);
    expect(row(cmp.rows, "Price")).toEqual({ label: "Price", same: false });
    expect(row(cmp.rows, "Floor number")).toEqual({ label: "Floor number", same: false });
    expect(row(cmp.rows, "Bedrooms")).toEqual({ label: "Bedrooms", same: true });
    const text = JSON.stringify(r);
    for (const secret of [first.ref, "₹45 lakh", String(first.id)]) expect(text).not.toContain(secret);
    expect((await publish(b.cookie, mine.id, true)).status).toBe("in_review");
  });

  it("LST-023 CHG-008 another user's listing with the same photos at a different address is not flagged", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const first = await flat(a.cookie);
    await publish(a.cookie, first.id);
    const copy = await flat(b.cookie, { address: "C-5, Gandhi Path", photos: first.seeds });
    expect(await publish(b.cookie, copy.id)).toEqual({ status: "active" });
  });

  it("LST-023 CHG-008 the same photo on the same user's other listing is refused at upload, at any address", async () => {
    const { cookie } = await register(c.app);
    const first = await flat(cookie);
    await publish(cookie, first.id);
    const body: any = await flatForSale(m, c.sql, { address: "C-5, Gandhi Path" });
    const other = (await req("POST", "/listings", cookie, body)).json();
    const r = await upload(c.app, cookie, other.id, await jpeg({ seed: first.seeds[0] }));
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toBe(`You have already used this photo on listing ${first.ref}`);
  });

  it("LST-021 CHG-008 same address and same photos from another user: only the address reason, no photos in the comparison", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const first = await flat(a.cookie);
    await publish(a.cookie, first.id);
    const copy = await flat(b.cookie, { photos: first.seeds });
    const r = await publish(b.cookie, copy.id);
    expect(r.needsReview.reasons).toEqual(["Possibly duplicate: another listing has this address"]);
    expect(r.needsReview.duplicates).toHaveLength(1);
    expect(r.needsReview.duplicates[0]).not.toHaveProperty("photos");
    expect(r.needsReview.duplicates[0]).not.toHaveProperty("matchingPhotos");
  });

  it("LST-024 later: the owner of a tagged listing can open Compare; nobody else can", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const first = await flat(a.cookie);
    await publish(a.cookie, first.id);
    const mine = await flat(b.cookie);
    await publish(b.cookie, mine.id, true);
    const cmp = await req("GET", `/listings/${mine.id}/duplicates`, b.cookie);
    expect(cmp.statusCode).toBe(200);
    expect(cmp.json().duplicates).toHaveLength(1);
    expect(cmp.json().duplicates[0].own).toBe(false);
    expect((await req("GET", `/listings/${mine.id}/duplicates`, a.cookie)).statusCode).toBe(404);
    // a clean listing has nothing to compare
    const clean = await flat(a.cookie, { address: "Z-9, Tonk Road" });
    expect((await req("GET", `/listings/${clean.id}/duplicates`, a.cookie)).json()).toEqual({ duplicates: [] });
  });
});

describe("ADM-007 possibly duplicate", () => {
  async function tagged() {
    const a = await register(c.app, { fullName: "Asha Verma" });
    const b = await register(c.app, { fullName: "Bharat Joshi" });
    const first = await flat(a.cookie);
    await publish(a.cookie, first.id);
    const copy = await flat(b.cookie, { price: 5_000_000 });
    await publish(b.cookie, copy.id, true);
    return { a, b, first, copy };
  }

  it("ADM-002 ADM-007 the admin sees the tag in the queue and the full comparison with owners and values", async () => {
    const { first, copy } = await tagged();
    const cookie = await admin();
    const q = (await req("GET", "/admin/reviews", cookie)).json();
    expect(q.items[0]).toMatchObject({ id: copy.id, kinds: ["duplicate"] });
    expect((await req("GET", "/admin/reviews?reason=duplicate", cookie)).json().total).toBe(1);
    const page = (await req("GET", `/admin/listings/${copy.id}`, cookie)).json();
    expect(page.possibleDuplicate).toBe(true);
    const cmp = page.duplicates[0];
    expect(cmp).toMatchObject({ id: first.id, ref: first.ref, owner: { fullName: "Asha Verma", role: "seller" }, sameOwner: false });
    expect(cmp).not.toHaveProperty("photos");
    expect(row(cmp.rows, "Price")).toEqual({ label: "Price", this: "₹50 lakh", other: "₹45 lakh", same: false });
  });

  it("ADM-007 Not a duplicate removes the tag, is recorded, keeps the listing in review and the pair is never flagged again", async () => {
    const { b, copy } = await tagged();
    const cookie = await admin();
    const res = await req("POST", `/admin/listings/${copy.id}/not-duplicate`, cookie);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ possibleDuplicate: false });
    expect(await status(copy.id)).toBe("in_review");
    const page = (await req("GET", `/admin/listings/${copy.id}`, cookie)).json();
    expect(page.possibleDuplicate).toBe(false);
    expect(page.duplicates).toEqual([]);
    expect(page.history.map((h: any) => h.action)).toEqual(["submitted", "not_duplicate"]);
    expect(page.history[1].adminUsername).toBe("admin");
    expect((await req("GET", "/admin/reviews?reason=duplicate", cookie)).json().total).toBe(0);
    expect((await req("POST", `/admin/listings/${copy.id}/not-duplicate`, cookie)).statusCode).toBe(409);
    // sent back and submitted again: the cleared pair does not come back
    await req("POST", `/admin/listings/${copy.id}/reject`, cookie, { note: "Fix the price" });
    expect(await publish(b.cookie, copy.id)).toEqual({ status: "changes_needed", needsReview: expect.objectContaining({ reasons: ["Submitted again after changes"], duplicates: [] }) });
  });

  it("ADM-007 only the admin: a seller cannot clear the tag; approving clears it", async () => {
    const { b, copy } = await tagged();
    expect((await req("POST", `/admin/listings/${copy.id}/not-duplicate`, b.cookie)).statusCode).toBe(401);
    expect((await req("POST", `/listings/${copy.id}/not-duplicate`, b.cookie)).statusCode).toBe(404);
    const cookie = await admin();
    await req("POST", `/admin/listings/${copy.id}/approve`, cookie);
    expect((await req("GET", `/listings/${copy.id}`, b.cookie)).json().possibleDuplicate).toBe(false);
  });
});

describe("CHG-007 reviewer gaps", () => {
  it("LST-022 MNG-004 editing an Active listing onto the user's own other address asks first", async () => {
    const { cookie } = await register(c.app);
    const first = await flat(cookie);
    await publish(cookie, first.id);
    const second = await flat(cookie, { address: "C-5, Gandhi Path" });
    await publish(cookie, second.id);
    const data = (await req("GET", `/listings/${second.id}`, cookie)).json().data;
    data.location.address = "B-12, Amrapali Marg";
    const asked = await req("PUT", `/listings/${second.id}`, cookie, data);
    expect(asked.statusCode).toBe(409);
    expect(asked.json().needsReview).toMatchObject({ reasons: [`Possibly duplicate: same address as your listing ${first.ref}`], ownDuplicate: true });
    expect((await req("PUT", `/listings/${second.id}?confirm=1`, cookie, data)).json().status).toBe("in_review");
    expect((await req("GET", `/listings/${second.id}`, cookie)).json().possibleDuplicate).toBe(true);
  });

  it("LST-024 the tag stays after the admin sends it back, and comes back on re-publish while the match remains", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const first = await flat(a.cookie);
    await publish(a.cookie, first.id);
    const copy = await flat(b.cookie);
    await publish(b.cookie, copy.id, true);
    const cookie = await admin();
    await req("POST", `/admin/listings/${copy.id}/reject`, cookie, { reasons: ["Duplicate listing"] });
    const view = (await req("GET", `/listings/${copy.id}`, b.cookie)).json();
    expect(view).toMatchObject({ status: "changes_needed", possibleDuplicate: true });
    expect((await req("GET", `/listings/${copy.id}/duplicates`, b.cookie)).json().duplicates).toHaveLength(1);
    const again = await publish(b.cookie, copy.id);
    expect(again.needsReview.reasons).toEqual(["Possibly duplicate: another listing has this address", "Submitted again after changes"]);
    await publish(b.cookie, copy.id, true);
    expect((await req("GET", `/listings/${copy.id}`, b.cookie)).json().possibleDuplicate).toBe(true);
  });

  it("ADM-007 Not a duplicate also clears the other listing when this pair was its only match", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const theirs = await flat(b.cookie);
    await publish(b.cookie, theirs.id);
    const mine = await flat(a.cookie);
    await publish(a.cookie, mine.id, true);                                       // tagged against theirs
    await req("POST", `/listings/${theirs.id}/status`, b.cookie, { status: "inactive" });
    await req("POST", `/listings/${theirs.id}/status`, b.cookie, { status: "active", confirm: true });  // now tagged against mine
    expect(await status(theirs.id)).toBe("in_review");
    const cookie = await admin();
    await req("POST", `/admin/listings/${mine.id}/not-duplicate`, cookie);
    const other = (await req("GET", `/admin/listings/${theirs.id}`, cookie)).json();
    expect(other.possibleDuplicate).toBe(false);
    expect(other.history.map((h: any) => h.action)).toEqual(["submitted", "not_duplicate"]);
    expect(await status(theirs.id)).toBe("in_review");
  });
});

describe("ADM-009 ADM-010 ADM-011 admin console", () => {
  it("ADM-009 overview counts and the oldest waiting items", async () => {
    const { copy } = await (async () => {
      const a = await register(c.app);
      const b = await register(c.app);
      const first = await flat(a.cookie);
      await publish(a.cookie, first.id);
      const copy = await flat(b.cookie);
      await publish(b.cookie, copy.id, true);
      return { copy };
    })();
    const waiting = await register(c.app, { fullName: "Waiting User" }, { pending: true });
    const cookie = await admin();
    const o = (await req("GET", "/admin/overview", cookie)).json();
    expect(o.counts).toEqual({ inReview: 1, possibleDuplicate: 1, accountsPending: 1, active: 1, listings: 2, users: 3 });
    expect(o.reviews.map((x: any) => x.id)).toEqual([copy.id]);
    expect(o.accounts).toEqual([expect.objectContaining({ id: waiting.id, fullName: "Waiting User", role: "seller" })]);
  });

  it("ADM-010 every listing of every user and status; search, filters and a read-only view of a draft", async () => {
    const a = await register(c.app, { fullName: "Asha Verma" });
    const b = await register(c.app, { fullName: "Bharat Joshi" });
    const live = await flat(a.cookie, { title: "Corner flat near park" });
    await publish(a.cookie, live.id);
    const draft = (await req("POST", "/listings", b.cookie, await flatForSale(m, c.sql, { address: "Q-1, Jhotwara Road", locality: "Raja Park" }))).json();
    const copy = await flat(b.cookie);
    await publish(b.cookie, copy.id, true);
    const cookie = await admin();
    const all = (await req("GET", "/admin/listings", cookie)).json();
    expect(all.total).toBe(3);
    expect(all.items.map((x: any) => x.id)).toEqual([copy.id, draft.id, live.id]);
    expect(all.items[0]).toMatchObject({ ref: copy.ref, ownerName: "Bharat Joshi", ownerRole: "seller", status: "in_review", possibleDuplicate: true, aiFlag: false });
    expect(all.cities).toEqual([expect.objectContaining({ name: "Jaipur" })]);
    const ids = async (qs: string) => (await req("GET", `/admin/listings?${qs}`, cookie)).json().items.map((x: any) => x.id);
    expect(await ids(`q=${live.ref}`)).toEqual([live.id]);
    expect(await ids("q=asha")).toEqual([live.id]);
    expect(await ids("q=corner")).toEqual([live.id]);
    expect(await ids("status=draft")).toEqual([draft.id]);
    expect(await ids("tag=duplicate")).toEqual([copy.id]);
    expect(await ids(`cityId=${all.cities[0].id}`)).toHaveLength(3);
    const view = await req("GET", `/admin/listings/${draft.id}`, cookie);
    expect(view.statusCode).toBe(200);
    expect(view.json().status).toBe("draft");
    expect((await req("GET", "/admin/listings", a.cookie)).statusCode).toBe(401);
  });

  it("ADM-011 all users with search and listing counts; one user with details, history and listings", async () => {
    const a = await register(c.app, { fullName: "Asha Verma" });
    await register(c.app, { fullName: "Bharat Joshi" }, { pending: true });
    const l = await flat(a.cookie);
    await publish(a.cookie, l.id);
    const cookie = await admin();
    const all = (await req("GET", "/admin/accounts?status=all", cookie)).json();
    expect(all.total).toBe(2);
    expect(all.items.find((x: any) => x.id === a.id)).toMatchObject({ fullName: "Asha Verma", approvalStatus: "approved", listingCount: 1 });
    const found = (await req("GET", `/admin/accounts?status=all&q=${encodeURIComponent(a.body.email as string)}`, cookie)).json();
    expect(found.items.map((x: any) => x.id)).toEqual([a.id]);
    expect((await req("GET", "/admin/accounts?status=all&q=bharat", cookie)).json().total).toBe(1);
    const one = (await req("GET", `/admin/accounts/${a.id}`, cookie)).json();
    expect(one.account).toMatchObject({ id: a.id, fullName: "Asha Verma", email: a.body.email, history: [] });
    expect(one.listings.map((x: any) => x.id)).toEqual([l.id]);
    expect((await req("GET", "/admin/accounts/999999", cookie)).statusCode).toBe(404);
  });
});
