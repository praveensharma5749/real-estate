import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import type { Meta } from "../src/meta.js";
import { byCode, clean, flatForSale, jpeg, locality, multipartBody, register, setup, upload, meta as getMeta, type Ctx } from "./helpers.js";

let c: Ctx;
let m: Meta;
c = await setup();
beforeAll(async () => { m = await getMeta(c.app); });
beforeEach(async () => { await clean(c.sql); });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

const req = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, cookie: string, payload?: unknown) =>
  c.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload: payload as object });
const create = async (cookie: string, body: unknown) => {
  const r = await req("POST", "/listings", cookie, body);
  if (r.statusCode !== 201) throw new Error(`create ${r.statusCode} ${r.body}`);
  return r.json().id as number;
};
const withPhotos = async (cookie: string, id: number, n = 3) => { for (let i = 0; i < n; i++) await upload(c.app, cookie, id); };
let flatNo = 0;  // each published flat gets its own address, so LST-020 (same address -> review) stays out of these tests
async function activeFlat(cookie: string, over: { title?: string; locality?: string } = {}) {
  const id = await create(cookie, await flatForSale(m, c.sql, { address: `B-${++flatNo}, Amrapali Marg`, ...over }));
  await withPhotos(cookie, id);
  const p = await req("POST", `/listings/${id}/publish`, cookie);
  if (p.statusCode !== 200) throw new Error(`publish ${p.body}`);
  return id;
}

describe("master data", () => {
  it("LST-003 plots allow only the purposes the master data gives them (Sale, Lease)", () => {
    const plot = byCode(m.types, "residential_plot");
    const codes = plot.purposeIds.map((id) => m.purposes.find((p) => p.id === id)!.code).sort();
    expect(codes).toEqual(["lease", "sale"]);
  });

  it("LST-004 cascading choices: Rajasthan's cities, then Jaipur's localities", async () => {
    const india = m.countries[0];
    const states = (await c.app.inject({ url: `/api/v1/meta/states?country=${india.id}` })).json();
    const raj = states.find((s: any) => s.name === "Rajasthan");
    const cities = (await c.app.inject({ url: `/api/v1/meta/cities?state=${raj.id}` })).json();
    expect(cities.map((x: any) => x.name)).toEqual(["Jaipur"]);
    const locs = (await c.app.inject({ url: `/api/v1/meta/localities?city=${cities[0].id}` })).json();
    expect(locs.map((x: any) => x.name)).toContain("Vaishali Nagar");
  });

  it("LST-005 plot fields: plot area required, no bedrooms/floor/furnishing/carpet; office has carpet and floors, no bedrooms", () => {
    const plot = byCode(m.types, "residential_plot").fields.map((f) => f.key);
    expect(plot).toContain("plotArea");
    for (const k of ["bedrooms", "bathrooms", "balconies", "floorNo", "furnishingId", "carpetArea"]) expect(plot).not.toContain(k);
    expect(byCode(m.types, "residential_plot").fields.find((f) => f.key === "plotArea")!.required).toBe(true);
    const office = byCode(m.types, "office").fields.map((f) => f.key);
    expect(office).toEqual(expect.arrayContaining(["carpetArea", "floorNo", "totalFloors"]));
    expect(office).not.toContain("bedrooms");
    expect(office).not.toContain("balconies");
  });

  it("LND-003 landing numbers come from master data", () => {
    expect(m.stats).toEqual({ cities: 12, localities: 166, propertyTypes: 13 });
  });
});

describe("listings", () => {
  it("LST-002 LST-014 a draft with only title and type gets a PR- reference that never changes", async () => {
    const { cookie } = await register(c.app);
    const id = await create(cookie, { basic: { title: "Nice flat", typeId: byCode(m.types, "flat").id } });
    const l = (await req("GET", `/listings/${id}`, cookie)).json();
    expect(l.status).toBe("draft");
    expect(l.ref).toMatch(/^PR-\d{6}$/);
    await req("PUT", `/listings/${id}`, cookie, { basic: { title: "Nicer flat", typeId: byCode(m.types, "flat").id } });
    expect((await req("GET", `/listings/${id}`, cookie)).json().ref).toBe(l.ref);
  });

  it("LST-002 everything saved comes back unchanged (moving between steps)", async () => {
    const { cookie } = await register(c.app);
    const body = await flatForSale(m, c.sql);
    const id = await create(cookie, { ...body, amenityIds: [byCode(m.amenityGroups.flatMap((g) => g.amenities), "lift").id],
      legal: { reraNumber: "RAJ/P/2024/123" }, pricing: { ...body.pricing, charges: [{ name: "Club membership", amount: 50000, frequencyId: byCode(m.chargeFrequencies, "one_time").id }] } });
    const l = (await req("GET", `/listings/${id}`, cookie)).json();
    expect(l.data.basic).toMatchObject(body.basic);
    expect(l.data.location).toMatchObject(body.location);
    expect(l.data.details).toMatchObject(body.details);
    expect(l.data.pricing.salePrice).toBe(4_500_000);
    expect(l.data.pricing.charges).toEqual([{ name: "Club membership", amount: 50000, frequencyId: byCode(m.chargeFrequencies, "one_time").id }]);
    expect(l.data.legal.reraNumber).toBe("RAJ/P/2024/123");
    expect(l.place).toMatchObject({ localityName: "Vaishali Nagar", cityName: "Jaipur", stateName: "Rajasthan" });
  });

  it("LST-002 areas are kept in the unit the user chose", async () => {
    const { cookie } = await register(c.app);
    const plot = byCode(m.types, "residential_plot");
    const id = await create(cookie, { basic: { typeId: plot.id }, details: { areaUnitId: byCode(m.areaUnits, "sq_yd").id, plotArea: 200 } });
    const [s] = await c.sql`select plot_area::float8 as a from listing_specifications where listing_id = ${id}`;
    expect(s.a).toBe(1800);
    expect((await req("GET", `/listings/${id}`, cookie)).json().data.details.plotArea).toBe(200);
  });

  it("LST-004 LST-015 bad PIN and a map pin outside India are refused with field errors", async () => {
    const { cookie } = await register(c.app);
    const r = await req("POST", "/listings", cookie, { location: { pin: "02101", lat: 51.5, lng: -0.1 } });
    expect(r.statusCode).toBe(400);
    const fields = r.json().errors.map((e: any) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["location.pin", "location.lat", "location.lng"]));
  });

  it("LST-005 the server does not store bedrooms for a plot", async () => {
    const { cookie } = await register(c.app);
    const id = await create(cookie, { basic: { typeId: byCode(m.types, "residential_plot").id }, details: { bedrooms: 3, plotArea: 1000, areaUnitId: byCode(m.areaUnits, "sq_ft").id } });
    const [s] = await c.sql`select bedrooms from listing_specifications where listing_id = ${id}`;
    expect(s.bedrooms).toBeNull();
  });

  it("LST-006 carpet above built-up, and floor 8 of 5, are refused", async () => {
    const { cookie } = await register(c.app);
    const flat = byCode(m.types, "flat").id;
    const a = await req("POST", "/listings", cookie, { basic: { typeId: flat }, details: { builtUpArea: 1000, carpetArea: 1200 } });
    expect(a.statusCode).toBe(400);
    expect(a.json().errors[0].field).toBe("details.carpetArea");
    const b = await req("POST", "/listings", cookie, { basic: { typeId: flat }, details: { floorNo: 8, totalFloors: 5 } });
    expect(b.json().errors[0].field).toBe("details.floorNo");
  });

  it("LST-007 rent needs monthly rent and deposit; a sale price is not stored; lease lock-in ≤ lease period", async () => {
    const { cookie } = await register(c.app);
    const body = await flatForSale(m, c.sql);
    const rent = byCode(m.purposes, "rent").id;
    const id = await create(cookie, { ...body, basic: { ...body.basic, purposeId: rent }, pricing: { salePrice: 100 } });
    await withPhotos(cookie, id);
    const p = await req("POST", `/listings/${id}/publish`, cookie);
    const fields = p.json().errors.map((e: any) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["pricing.monthlyRent", "pricing.securityDeposit"]));
    expect(fields).not.toContain("pricing.salePrice");
    const [pr] = await c.sql`select sale_price from listing_pricing where listing_id = ${id}`;
    expect(pr.salePrice).toBeNull();
    const lease = byCode(m.purposes, "lease").id;
    const plot = byCode(m.types, "residential_plot").id;
    const bad = await req("PUT", `/listings/${id}`, cookie, { basic: { typeId: plot, purposeId: lease }, pricing: { monthlyRent: 50000, leasePeriodMonths: 12, lockInMonths: 24 } });
    expect(bad.json().errors[0].field).toBe("pricing.lockInMonths");
  });

  it("LST-008 commercial listings keep only commercial amenities", async () => {
    const { cookie } = await register(c.app);
    const all = m.amenityGroups.flatMap((g) => g.amenities);
    const id = await create(cookie, { basic: { typeId: byCode(m.types, "office").id }, amenityIds: [byCode(all, "conference_room").id, byCode(all, "swimming_pool").id] });
    const kept = await c.sql`select a.code from listing_amenities la join amenities a on a.id = la.amenity_id where listing_id = ${id}`;
    expect(kept.map((x) => x.code)).toEqual(["conference_room"]);
  });

  it("LST-009 a JPEG with GPS data is stored as WebP without metadata, plus a thumbnail", async () => {
    const { cookie } = await register(c.app);
    const id = await create(cookie, { basic: { title: "Photo test" } });
    const r = await upload(c.app, cookie, id, await jpeg({ gps: true, width: 3000 }));
    expect(r.statusCode).toBe(201);
    const [img] = await c.sql`select path, thumb_path, width from listing_images where listing_id = ${id}`;
    const full = c.store.files.get(`listing-images/${img.path}`)!;
    const md = await sharp(full).metadata();
    expect(md.format).toBe("webp");
    expect(md.exif).toBeUndefined();
    expect(img.width).toBeLessThanOrEqual(1920);
    expect(c.store.files.has(`listing-images/${img.thumbPath}`)).toBe(true);
    const served = await c.app.inject({ url: `/api/v1/images/${r.json().id}?size=thumb`, headers: { cookie } });
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toBe("image/webp");
  });

  it("LST-009 cover and order: third image becomes the only cover and moves first", async () => {
    const { cookie } = await register(c.app);
    const id = await create(cookie, { basic: { title: "Order test" } });
    const ids: number[] = [];
    for (let i = 0; i < 3; i++) ids.push((await upload(c.app, cookie, id)).json().id);
    expect((await req("PUT", `/listings/${id}/images/${ids[2]}/cover`, cookie)).statusCode).toBe(200);
    expect((await req("PUT", `/listings/${id}/images/order`, cookie, { ids: [ids[2], ids[0], ids[1]] })).statusCode).toBe(200);
    const imgs = (await req("GET", `/listings/${id}`, cookie)).json().images;
    expect(imgs.map((i: any) => i.id)).toEqual([ids[2], ids[0], ids[1]]);
    expect(imgs.filter((i: any) => i.isCover).map((i: any) => i.id)).toEqual([ids[2]]);
  });

  it("LST-009 limits: 12 MB image, GIF and 31st image are refused with the reason", async () => {
    const { cookie } = await register(c.app);
    const id = await create(cookie, { basic: { title: "Limits test" } });
    const big = await upload(c.app, cookie, id, Buffer.alloc(12 * 1024 * 1024, 1));
    expect(big.statusCode).toBe(400);
    expect(big.json().error).toMatch(/10 MB/);
    const gif = await upload(c.app, cookie, id, Buffer.from("GIF89a....."), "a.gif", "image/gif");
    expect(gif.statusCode).toBe(400);
    expect(gif.json().error).toMatch(/JPEG, PNG or WebP/);
    for (let i = 0; i < 30; i++) expect((await upload(c.app, cookie, id, await jpeg({ width: 120 }))).statusCode).toBe(201);
    const extra = await upload(c.app, cookie, id, await jpeg({ width: 120 }));
    expect(extra.statusCode).toBe(400);
    expect(extra.json().error).toMatch(/30 photos/);
  });

  it("LST-010 documents are private: another user gets not found", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const id = await create(a.cookie, { basic: { title: "Doc test" } });
    const typeId = byCode(m.documentTypes, "sale_deed").id;
    const mp = multipartBody(Buffer.from("%PDF-1.4\n%test\n"), "deed.pdf", "application/pdf");
    const up = await c.app.inject({ method: "POST", url: `/api/v1/listings/${id}/documents?typeId=${typeId}`, payload: mp.payload, headers: { ...mp.headers, cookie: a.cookie } });
    expect(up.statusCode).toBe(201);
    const docId = up.json().id;
    expect((await c.app.inject({ url: `/api/v1/documents/${docId}`, headers: { cookie: a.cookie } })).statusCode).toBe(200);
    expect((await c.app.inject({ url: `/api/v1/documents/${docId}`, headers: { cookie: b.cookie } })).statusCode).toBe(404);
    expect((await c.app.inject({ url: `/api/v1/documents/${docId}` })).statusCode).toBe(401);
  });

  it("LST-011 LST-013 a complete listing with 3 photos publishes at once with additional info empty", async () => {
    const { cookie } = await register(c.app);
    const id = await activeFlat(cookie);
    const l = (await req("GET", `/listings/${id}`, cookie)).json();
    expect(l.status).toBe("active");
    expect(l.publishedAt).toBeTruthy();
  });

  it("LST-013 an incomplete listing lists every missing item and its step", async () => {
    const { cookie } = await register(c.app);
    const id = await create(cookie, { basic: { title: "Short", typeId: byCode(m.types, "flat").id } });
    const r = await req("POST", `/listings/${id}/publish`, cookie);
    expect(r.statusCode).toBe(400);
    const errs = r.json().errors;
    expect(errs).toContainEqual(expect.objectContaining({ field: "basic.title", step: "basic" }));
    expect(errs).toContainEqual(expect.objectContaining({ field: "location.localityId", step: "location" }));
    expect(errs).toContainEqual(expect.objectContaining({ field: "details.bedrooms", step: "details" }));
    expect(errs).toContainEqual(expect.objectContaining({ field: "images", step: "media" }));
    expect((await req("GET", `/listings/${id}`, cookie)).json().status).toBe("draft");
  });

  it("LST-012 a broker cannot publish without owner name, mobile and authorisation; a seller is never asked", async () => {
    const [city] = await c.sql`select id from cities where name = 'Jaipur'`;
    const broker = await register(c.app, { role: "broker", broker: { agencyName: "Pink City Realty", businessAddress: "12 MI Road, Jaipur", cityId: city.id, businessPhone: "9123456780" } });
    const id = await create(broker.cookie, await flatForSale(m, c.sql));
    await withPhotos(broker.cookie, id);
    const r = await req("POST", `/listings/${id}/publish`, broker.cookie);
    expect(r.json().errors.map((e: any) => e.field)).toEqual(["owner.ownerName", "owner.ownerMobile", "owner.ownerAuthorised"]);
    const body = await flatForSale(m, c.sql);
    await req("PUT", `/listings/${id}`, broker.cookie, { ...body, owner: { ownerName: "Mr Gupta", ownerMobile: "9812345678", ownerAuthorised: true } });
    expect((await req("POST", `/listings/${id}/publish`, broker.cookie)).statusCode).toBe(200);

    const seller = await register(c.app);
    const sid = await create(seller.cookie, { ...body, owner: { ownerName: "Ignored" } });
    expect(await c.sql`select 1 from listing_owner_details where listing_id = ${sid}`).toHaveLength(0);
  });
});

describe("listing management", () => {
  it("MNG-001 MNG-002 filter Rent + Active + search 'vaishali' shows only matching own listings, 12 per page", async () => {
    const { cookie } = await register(c.app);
    const other = await register(c.app);
    const rent = byCode(m.purposes, "rent").id;
    const base = await flatForSale(m, c.sql);
    const rentBody = { ...base, basic: { ...base.basic, title: "2 BHK for rent near Vaishali", purposeId: rent }, pricing: { monthlyRent: 18000, securityDeposit: 36000 } };
    for (let i = 0; i < 13; i++) { const id = await create(cookie, { ...rentBody, location: { ...rentBody.location, address: `R-${i}, Vaishali` } }); await withPhotos(cookie, id); await req("POST", `/listings/${id}/publish`, cookie); }
    await create(cookie, rentBody);                                         // draft: excluded
    await activeFlat(cookie);                                               // sale: excluded
    const rajaPark = await create(cookie, { ...rentBody, basic: { ...rentBody.basic, title: "Flat for rent in Raja Park" }, location: { ...rentBody.location, localityId: await locality(c.sql, "Raja Park") } });
    await withPhotos(cookie, rajaPark); await req("POST", `/listings/${rajaPark}/publish`, cookie);  // no "vaishali": excluded
    const oid = await create(other.cookie, { ...rentBody, location: { ...rentBody.location, address: "R-99, Vaishali" } }); await withPhotos(other.cookie, oid); await req("POST", `/listings/${oid}/publish`, other.cookie);

    const p1 = (await req("GET", "/listings?purpose=rent&status=active&q=vaishali", cookie)).json();
    expect(p1.total).toBe(13);
    expect(p1.items).toHaveLength(12);
    expect(p1.items.every((x: any) => x.status === "active" && x.purpose === "rent")).toBe(true);
    const p2 = (await req("GET", "/listings?purpose=rent&status=active&q=vaishali&page=2", cookie)).json();
    expect(p2.items).toHaveLength(1);
    const byRef = (await req("GET", `/listings?q=${p1.items[0].ref.toLowerCase()}`, cookie)).json();
    expect(byRef.total).toBe(1);
  });

  it("MNG-003 deactivate, re-activate runs publish checks; sold only for sale; delete removes files", async () => {
    const { cookie } = await register(c.app);
    const id = await activeFlat(cookie);
    expect((await req("POST", `/listings/${id}/status`, cookie, { status: "inactive" })).statusCode).toBe(200);
    expect((await req("GET", `/listings/${id}`, cookie)).json().status).toBe("inactive");
    await c.sql`delete from listing_pricing where listing_id = ${id}`;       // make it incomplete behind the API's back
    const again = await req("POST", `/listings/${id}/status`, cookie, { status: "active" });
    expect(again.statusCode).toBe(400);
    expect(again.json().errors[0].field).toBe("pricing.salePrice");
    expect((await req("POST", `/listings/${id}/status`, cookie, { status: "rented" })).statusCode).toBe(400);
    const id2 = await activeFlat(cookie);
    expect((await req("POST", `/listings/${id2}/status`, cookie, { status: "sold" })).statusCode).toBe(200);
    const before = c.store.files.size;
    expect((await req("DELETE", `/listings/${id2}`, cookie)).statusCode).toBe(200);
    expect(c.store.files.size).toBe(before - 6);                              // 3 photos + 3 thumbnails
    expect(await c.sql`select 1 from listings where id = ${id2}`).toHaveLength(0);
  });

  it("MNG-004 an edit that removes the price of an active listing is refused and nothing changes", async () => {
    const { cookie } = await register(c.app);
    const id = await activeFlat(cookie);
    const body = await flatForSale(m, c.sql, { title: "Changed title for the flat" });
    const r = await req("PUT", `/listings/${id}`, cookie, { ...body, pricing: {} });
    expect(r.statusCode).toBe(400);
    expect(r.json().errors[0].field).toBe("pricing.salePrice");
    const l = (await req("GET", `/listings/${id}`, cookie)).json();
    expect(l.data.basic.title).toBe("3 BHK flat in Vaishali Nagar");
    expect(l.data.pricing.salePrice).toBe(4_500_000);
  });

  it("MNG-005 another user's listing answers 404 for read, edit, delete, status, upload and nothing changes", async () => {
    const a = await register(c.app);
    const b = await register(c.app);
    const id = await activeFlat(a.cookie);
    expect((await req("GET", `/listings/${id}`, b.cookie)).statusCode).toBe(404);
    expect((await req("PUT", `/listings/${id}`, b.cookie, { basic: { title: "Hacked title here" } })).statusCode).toBe(404);
    expect((await req("DELETE", `/listings/${id}`, b.cookie)).statusCode).toBe(404);
    expect((await req("POST", `/listings/${id}/status`, b.cookie, { status: "inactive" })).statusCode).toBe(404);
    expect((await upload(c.app, b.cookie, id)).statusCode).toBe(404);
    const [img] = await c.sql`select id from listing_images where listing_id = ${id} limit 1`;
    expect((await c.app.inject({ url: `/api/v1/images/${img.id}`, headers: { cookie: b.cookie } })).statusCode).toBe(404);
    const l = (await req("GET", `/listings/${id}`, a.cookie)).json();
    expect(l.status).toBe("active");
    expect(l.data.basic.title).toBe("3 BHK flat in Vaishali Nagar");
    expect(l.images).toHaveLength(3);
  });
});

describe("dashboard", () => {
  it("DSH-001 DSH-002 counts, 5 most recent and own data only", async () => {
    const { cookie } = await register(c.app, { fullName: "Priya Sharma" });
    const other = await register(c.app);
    await activeFlat(other.cookie);
    const empty = (await req("GET", "/dashboard", cookie)).json();
    expect(empty.counts).toEqual({ total: 0, active: 0, draft: 0, inactive: 0, sold: 0, rented: 0, inReview: 0, changesNeeded: 0 });
    expect(empty.recent).toEqual([]);
    await activeFlat(cookie); await activeFlat(cookie);
    await create(cookie, { basic: { title: "Draft one" } });
    const inact = await activeFlat(cookie); await req("POST", `/listings/${inact}/status`, cookie, { status: "inactive" });
    const sold = await activeFlat(cookie); await req("POST", `/listings/${sold}/status`, cookie, { status: "sold" });
    const d = (await req("GET", "/dashboard", cookie)).json();
    expect(d.firstName).toBe("Priya");
    expect(d.counts).toEqual({ total: 5, active: 2, draft: 1, inactive: 1, sold: 1, rented: 0, inReview: 0, changesNeeded: 0 });
    expect(d.recent).toHaveLength(5);
  });
});

describe("review fixes", () => {
  it("LST-005 BR-003 acre and square-metre areas survive repeated saves unchanged", async () => {
    const { cookie } = await register(c.app);
    const plot = byCode(m.types, "agricultural_land").id;
    const body = { basic: { typeId: plot }, details: { areaUnitId: byCode(m.areaUnits, "acre").id, plotArea: 1.125 } };
    const id = await create(cookie, body);
    for (let i = 0; i < 2; i++) {
      const d = (await req("GET", `/listings/${id}`, cookie)).json().data;
      expect(d.details.plotArea).toBe(1.125);
      await req("PUT", `/listings/${id}`, cookie, d);
    }
    const [s] = await c.sql`select plot_area::float8 as a from listing_specifications where listing_id = ${id}`;
    expect(s.a).toBe(49005);
    const flat = await create(cookie, { basic: { typeId: byCode(m.types, "flat").id }, details: { areaUnitId: byCode(m.areaUnits, "sq_m").id, builtUpArea: 100 } });
    const d2 = (await req("GET", `/listings/${flat}`, cookie)).json().data;
    expect(d2.details.builtUpArea).toBe(100);
  });

  it("LST-015 an area too large to store is a field error, not a server error", async () => {
    const { cookie } = await register(c.app);
    const r = await req("POST", "/listings", cookie, { basic: { typeId: byCode(m.types, "agricultural_land").id }, details: { areaUnitId: byCode(m.areaUnits, "acre").id, plotArea: 90_000_000 } });
    expect(r.statusCode).toBe(400);
    expect(r.json().errors[0].field).toBe("details.plotArea");
  });

  it("DSH-001 recent listings are the most recently added", async () => {
    const { cookie } = await register(c.app);
    const first = await create(cookie, { basic: { title: "First added" } });
    const second = await create(cookie, { basic: { title: "Second added" } });
    await req("PUT", `/listings/${first}`, cookie, { basic: { title: "First added, edited later" } });
    const d = (await req("GET", "/dashboard", cookie)).json();
    expect(d.recent.map((x: any) => x.id)).toEqual([second, first]);
  });
});
