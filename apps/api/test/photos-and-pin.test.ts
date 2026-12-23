import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { loadConfig } from "../src/config.js";
import type { Meta } from "../src/meta.js";
import { brokerCity, clean, flatForSale, jpeg, locality, register, setup, upload, meta as getMeta, type Ctx } from "./helpers.js";

let c: Ctx;
let m: Meta;
c = await setup();
beforeAll(async () => { m = await getMeta(c.app); });
beforeEach(async () => { await clean(c.sql); c.geo.places.clear(); c.geo.queries.length = 0; c.geo.fail = false; c.geo.failOn.clear(); });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, cookie: string, payload?: unknown) =>
  c.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload: payload as object });
const create = async (cookie: string, body: unknown = { basic: { title: "Photo test listing" } }) => {
  const r = await req("POST", "/listings", cookie, body);
  if (r.statusCode !== 201) throw new Error(`create ${r.statusCode} ${r.body}`);
  return r.json() as { id: number; ref: string };
};
const photoCount = async () => (await c.sql`select count(*)::int as n from listing_images`)[0].n as number;

describe("LST-016 duplicate photos (same user only)", () => {
  it("LST-016 the same photo on another of my listings is refused with that listing's reference; nothing stored", async () => {
    const { cookie } = await register(c.app);
    const first = await create(cookie);
    const second = await create(cookie);
    const photo = await jpeg({ seed: 101 });
    expect((await upload(c.app, cookie, first.id, photo)).statusCode).toBe(201);
    const rows = await photoCount(), files = c.store.files.size;
    const r = await upload(c.app, cookie, second.id, photo);
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toBe(`You have already used this photo on listing ${first.ref}`);
    expect(await photoCount()).toBe(rows);
    expect(c.store.files.size).toBe(files);
  });

  it("LST-016 a resized, re-saved or PNG copy on the same listing is refused as already on this listing", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    const photo = await jpeg({ seed: 202, width: 1600 });
    expect((await upload(c.app, cookie, id, photo)).statusCode).toBe(201);
    const copies = [
      await sharp(photo).resize(700).jpeg({ quality: 60 }).toBuffer(),
      await sharp(photo).png().toBuffer(),
      await sharp(photo).webp().toBuffer(),
    ];
    for (const [i, copy] of copies.entries()) {
      const r = await upload(c.app, cookie, id, copy, ["a.jpg", "a.png", "a.webp"][i], ["image/jpeg", "image/png", "image/webp"][i]);
      expect(r.statusCode).toBe(400);
      expect(r.json().error).toBe("This photo is already on this listing");
    }
  });

  it("LST-016 picking two copies at once: the first is uploaded, the second refused, others uploaded", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    const a = await jpeg({ seed: 303 });
    const codes = [];
    for (const f of [a, a, await jpeg({ seed: 304 })]) codes.push((await upload(c.app, cookie, id, f)).statusCode);
    expect(codes).toEqual([201, 400, 201]);
  });

  it("LST-016 a different user may upload the same photo (brokers may list the same property)", async () => {
    const owner = await register(c.app);
    const broker = await register(c.app, { role: "broker", broker: { agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityId: await brokerCity(c.sql), businessPhone: "9123456780" } });
    const photo = await jpeg({ seed: 404 });
    expect((await upload(c.app, owner.cookie, (await create(owner.cookie)).id, photo)).statusCode).toBe(201);
    expect((await upload(c.app, broker.cookie, (await create(broker.cookie)).id, photo)).statusCode).toBe(201);
  });

  it("LST-016 after the photo or its listing is deleted, the same photo can be uploaded again", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    const photo = await jpeg({ seed: 505 });
    const img = (await upload(c.app, cookie, id, photo)).json().id;
    expect((await req("DELETE", `/listings/${id}/images/${img}`, cookie)).statusCode).toBe(200);
    expect((await upload(c.app, cookie, id, photo)).statusCode).toBe(201);
    expect((await req("DELETE", `/listings/${id}`, cookie)).statusCode).toBe(200);
    expect((await upload(c.app, cookie, (await create(cookie)).id, photo)).statusCode).toBe(201);
  });

  it("LST-016 two shots of the same room (camera moved 10%) are both accepted", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    const room = readFileSync(new URL("../../web/public/images/living.webp", import.meta.url));
    const { width, height } = await sharp(room).metadata();
    const w = Math.round(width! * 0.9);
    const left = await sharp(room).extract({ left: 0, top: 0, width: w, height: height! }).jpeg().toBuffer();
    const right = await sharp(room).extract({ left: width! - w, top: 0, width: w, height: height! }).jpeg().toBuffer();
    expect((await upload(c.app, cookie, id, left)).statusCode).toBe(201);
    expect((await upload(c.app, cookie, id, right)).statusCode).toBe(201);
  });

  it("LST-009 a damaged image file is refused with the reason, not a server error", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    const whole = await jpeg({ seed: 909 });
    const r = await upload(c.app, cookie, id, whole.subarray(0, Math.round(whole.length / 2)));
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(/JPEG, PNG or WebP/);
    expect(await photoCount()).toBe(0);
  });

  it("LST-016 LST-017 a mistyped threshold setting falls back to the default instead of turning the check off", () => {
    process.env.PHOTO_BLUR_MIN = "abc"; process.env.PHOTO_DUP_MAX_DIST = "";
    try {
      const cfg = loadConfig();
      expect(cfg.photoBlurMin).toBe(2.5);
      expect(cfg.photoDupMaxDist).toBe(10);
    } finally { delete process.env.PHOTO_BLUR_MIN; delete process.env.PHOTO_DUP_MAX_DIST; }
  });

  it("LST-016 different photos are all accepted", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    for (let i = 0; i < 6; i++) expect((await upload(c.app, cookie, id, await jpeg())).statusCode).toBe(201);
  });
});

describe("LST-017 blurry photos", () => {
  it("LST-017 a blurry photo is refused with the reason and nothing is stored; the sharp original is accepted", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    const photo = await jpeg({ seed: 606, width: 1600 });
    const blurry = await sharp(photo).blur(3).jpeg().toBuffer();
    const files = c.store.files.size;
    const r = await upload(c.app, cookie, id, blurry);
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toBe("This photo is too blurry. Please upload a sharper one.");
    expect(await photoCount()).toBe(0);
    expect(c.store.files.size).toBe(files);
    expect((await upload(c.app, cookie, id, photo)).statusCode).toBe(201);
  });

  it("LST-017 dark and low-contrast photos that are in focus are accepted", async () => {
    const { cookie } = await register(c.app);
    const { id } = await create(cookie);
    const dark = await sharp(await jpeg({ seed: 707 })).modulate({ brightness: 0.35 }).jpeg().toBuffer();
    const flat = await sharp(await jpeg({ seed: 708 })).linear(0.4, 120).jpeg().toBuffer();
    expect((await upload(c.app, cookie, id, dark)).statusCode).toBe(201);
    expect((await upload(c.app, cookie, id, flat)).statusCode).toBe(201);
  });
});

describe("LST-018 pin from the address", () => {
  const JAIPUR = { lat: 26.9124, lng: 75.7873 };
  const ADDRESS_Q = "B-12, Amrapali Marg, Vaishali Nagar, Jaipur, Rajasthan, 302021, India";
  const LOCALITY_Q = "Vaishali Nagar, Jaipur, Rajasthan, India";
  const geocode = async (cookie: string, q: Record<string, string | number>) =>
    req("GET", `/geocode?${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]))}`, cookie);
  const q = async () => ({ localityId: await locality(c.sql), address: "B-12, Amrapali Marg", pin: "302021" });

  it("LST-018 the typed address is looked up and the pin placed there", async () => {
    const { cookie } = await register(c.app);
    c.geo.places.set(ADDRESS_Q, { lat: 26.9118, lng: 75.7417 });
    const r = await geocode(cookie, await q());
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ pin: { lat: 26.9118, lng: 75.7417 }, precision: "address" });
    expect(c.geo.queries).toEqual([ADDRESS_Q]);
  });

  it("LST-018 address not found: the locality is used", async () => {
    const { cookie } = await register(c.app);
    c.geo.places.set(LOCALITY_Q, { lat: 26.9116, lng: 75.7388 });
    const r = await geocode(cookie, await q());
    expect(r.json()).toEqual({ pin: { lat: 26.9116, lng: 75.7388 }, precision: "locality" });
    expect(c.geo.queries).toEqual([ADDRESS_Q, LOCALITY_Q]);
  });

  it("LST-018 a result more than 50 km from the city centre is ignored; nothing found gives no pin", async () => {
    const { cookie } = await register(c.app);
    c.geo.places.set(ADDRESS_Q, { lat: 19.076, lng: 72.8777 });            // Mumbai
    c.geo.places.set(LOCALITY_Q, { lat: JAIPUR.lat + 0.5, lng: JAIPUR.lng }); // ~55 km north
    const r = await geocode(cookie, await q());
    expect(r.json()).toEqual({ pin: null, precision: null });
  });

  it("LST-018 the full-address lookup fails: the locality is still tried", async () => {
    const { cookie } = await register(c.app);
    c.geo.failOn.add(ADDRESS_Q);
    c.geo.places.set(LOCALITY_Q, { lat: 26.9116, lng: 75.7388 });
    expect((await geocode(cookie, await q())).json()).toEqual({ pin: { lat: 26.9116, lng: 75.7388 }, precision: "locality" });
  });

  it("LST-018 lookup service down: answers no pin instead of an error", async () => {
    const { cookie } = await register(c.app);
    c.geo.fail = true;
    const r = await geocode(cookie, await q());
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ pin: null, precision: null });
  });

  it("LST-018 needs login; an unknown locality is refused", async () => {
    expect((await c.app.inject({ method: "GET", url: "/api/v1/geocode?localityId=1" })).statusCode).toBe(401);
    const { cookie } = await register(c.app);
    expect((await geocode(cookie, { localityId: 99999999 })).statusCode).toBe(400);
    expect(c.geo.queries).toEqual([]);
  });
});
