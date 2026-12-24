import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { T } from "../src/bot/text.js";
import { matchNames, readArea, readChange, readCharges, readCount, readDate, readMoney } from "../src/bot/parse.js";
import { SendError } from "../src/bot/whatsapp.js";
import { MIN, NOON, idsOf, setupBot, tap, textOf } from "./bot-helpers.js";
import { cookieOf, jpeg } from "./helpers.js";

const b = await setupBot({ sms: true, ai: true, wa: { ourNumber: "911400000000" } });
const say = b.say;
b.say = (m, who) => { b.jump(new Date(b.now().getTime() + 5000)); return say(m, who); };      // people take a few seconds
beforeEach(() => b.clean());
afterAll(() => b.close());

type Who = Parameters<typeof b.say>[1];
type Msg = Parameters<typeof b.say>[0];
const last = async (m: Msg, who?: Who) => textOf((await b.say(m, who)).at(-1));
const en = T.en;
const post = (url: string, payload: object, cookie = "") => b.app.inject({ method: "POST", url: `/api/v1${url}`, payload, headers: cookie ? { cookie } : {} });
const admin = async () => cookieOf(await post("/admin/auth/login", { username: "admin", password: "12345678" }));

/** An approved account made in chat; the notice and alerts are answered. */
async function account(role: "seller" | "broker" = "seller", who?: Who) {
  await b.say("hi", who); await b.say(tap(role === "broker" ? "lister" : "sell"), who); await b.say(tap("yes"), who); await b.say(tap("yes"), who); await b.say(tap("yes"), who);
  await b.say(/^\d{6}/.exec(b.texts.at(-1)!.text)![0], who);
  if (role === "broker") { await b.say(tap("broker"), who); await b.say("Ravi Mehta", who); await b.say("Mehta Homes", who); await b.say("12 MI Road", who); await b.say("Jaipur", who); await b.say(tap("same"), who); }
  else await b.say("Priya Sharma", who);
  await b.sql`update users set approval_status = 'approved'`;
}
let n = 0;
const photo = async (file?: Buffer) => { const id = `m${++n}`; b.files.set(id, file ?? (await jpeg())); return { type: "image", image: { id, mime_type: "image/jpeg" } }; };
/** Sends an album and waits for the background photo checks. */
async function album(count: number, who?: Who) {
  const from = b.sent.length;
  for (let i = 0; i < count; i++) await b.post(b.message(await photo(), who));
  await b.run(); await b.app.checks.idle();
  return b.sent.slice(from).map((s) => textOf(s.message));
}
/** Answers questions by the start of their text until none fits; returns the last thing the bot said. */
async function answer(answers: [question: string, reply: Msg][], first: string, who?: Who) {
  let t = first;
  for (let i = 0; i < 40; i++) {
    const a = answers.find(([q]) => t.includes(q));
    if (!a) return t;
    t = await last(a[1], who);
  }
  throw new Error(`stuck at: ${t}`);
}
const optionId = async (table: string, code: string) => String((await b.sql.unsafe(`select id from ${table} where code = '${code}'`))[0].id);
const choose = async (table: string, code: string) => tap(await optionId(table, code));
const start = async (intent: string, who?: Who) => { await b.say("menu", who); return last(tap(intent), who); };
const rentFlat = async (): Promise<[string, Msg][]> => [
  [en.askCategory, await choose("property_categories", "residential")], [en.askType, await choose("property_types", "flat")], [en.askPin, tap("skip")],
  [en.askCity, "jaipur"], [en.askLocality, "vaishali nagar"], [en.askAddress, "B-12, Amrapali Marg"], [en.askPincode, "302021"],
  [en.detail.builtUpArea!, "1,200 sq ft"], [en.detail.bedrooms!, "2 BHK"], [en.detail.bathrooms!, "2"], [en.detail.floorNo!, "ground floor"], [en.detail.totalFloors!, "5"],
  [en.detail.coveredParking!, "1"], [en.detail.furnishingId!, await choose("furnishing_types", "semi_furnished")], [en.detail.constructionStatusId!, await choose("construction_statuses", "ready_to_move")],
  [en.detail.availableFrom!, "1 Feb"], [en.askRent, "18k"], [en.askDeposit, "2 months"], [en.askMaintenance, "1500"], [en.askRentNegotiable, tap("yes")],
  [en.askCharges(false, false), "Water 300 monthly, Moving charge 2,000"], [en.askAmenities, "1, 2"],
];
/** A complete rental flat, up to the preview. */
async function toPreview() {
  b.geo.at = { lat: 26.91, lng: 75.74 };
  expect(await answer(await rentFlat(), await start("rent_out"))).toBe(en.askPhotos(0, 3));
  await album(3);
  return last(tap("done"));
}
const listing = async (id?: number) => (await b.sql`select l.id, l.ref, l.title, l.description, s.code as status, p.sale_price, p.monthly_rent, p.security_deposit, p.maintenance_monthly, p.maintenance_included, p.negotiable,
    x.built_up_area::float8, x.plot_area::float8, x.bedrooms, x.floor_no, x.total_floors, x.covered_parking, to_char(x.available_from, 'YYYY-MM-DD') as available_from, x.facing_id, x.age_years, loc.name as locality, lo.address, lo.pin,
    st_y(lo.location::geometry) as lat, o.owner_name, o.owner_mobile, o.owner_authorised
  from listings l join listing_statuses s on s.id = l.status_id left join listing_pricing p on p.listing_id = l.id left join listing_specifications x on x.listing_id = l.id
    left join listing_locations lo on lo.listing_id = l.id left join localities loc on loc.id = lo.locality_id left join listing_owner_details o on o.listing_id = l.id
  ${id ? b.sql`where l.id = ${id}` : b.sql``} order by l.id desc limit 1`)[0];

describe("reading what people type", () => {
  it("CLS-004 money, counts, areas, dates and charges", () => {
    const money: [string, number | undefined][] = [["18000", 18000], ["₹18,000", 18000], ["18k", 18000], ["42 lakh", 4_200_000], ["42.5 lac", 4_250_000], ["1.2 cr", 12_000_000], ["1 crore", 1e7], ["४२ लाख", 4_200_000], ["Rs. 1,50,000/-", 150000], ["price on request", undefined]];
    for (const [s, v] of money) expect(readMoney(s), s).toBe(v);
    expect(["3 BHK", "ground floor", "basement", "none", "5th", "many"].map(readCount)).toEqual([3, 0, -1, 0, 5, undefined]);
    expect(["1200", "1,200 sq ft", "200 gaj", "200 sq. yards", "150 गज", "2 acres", "big"].map((s) => readArea(s))).toEqual([{ value: 1200, unit: undefined }, { value: 1200, unit: "sq_ft" }, { value: 200, unit: "sq_yd" }, { value: 200, unit: "sq_yd" }, { value: 150, unit: "sq_yd" }, { value: 2, unit: "acre" }, undefined]);
    const dates: [string, string | undefined][] = [["today", "2027-01-20"], ["आज", "2027-01-20"], ["1 Feb", "2027-02-01"], ["5 January", "2028-01-05"], ["1st Feb 2027", "2027-02-01"], ["Dec 2027", "2027-12-01"], ["01/02/2027", "2027-02-01"], ["2027-02-30", undefined], ["31 Feb", undefined], ["soon", undefined]];
    for (const [s, v] of dates) expect(readDate(s, NOON), s).toBe(v);
    expect(readCharges("Parking 2 lakh, Club: ₹50,000; Water 300 monthly")).toEqual([{ name: "Parking", amount: 200000, frequency: "one_time" }, { name: "Club", amount: 50000, frequency: "one_time" }, { name: "Water", amount: 300, frequency: "monthly" }]);
    expect(readCharges("50000")).toBeUndefined(); expect(readCharges("Parking")).toBeUndefined();
  });
  it("CLS-009 tells a change from a search or a chat", () => {
    const yes: [string, object][] = [["change rent to 18000", { kind: "rent", value: 18000 }], ["price 42 lakh", { kind: "price", value: 4_200_000 }], ["Deposit 40000", { kind: "deposit", value: 40000 }], ["sold", { kind: "status", status: "sold" }],
      ["flat sold out", { kind: "status", status: "sold" }], ["rented out", { kind: "status", status: "rented" }], ["pause", { kind: "status", status: "inactive" }], ["renew", { kind: "status", status: "active" }], ["available from 1 Feb", { kind: "available", date: "2027-02-01" }], ["किराया 18000", { kind: "rent", value: 18000 }], ["बिक गया", { kind: "status", status: "sold" }]];
    for (const [s, v] of yes) expect(readChange(s, NOON), s).toEqual(v);
    for (const s of ["2bhk on rent under 15k", "rent chahiye 15000 tak", "is it sold?", "what is the price", "hello", "I sold my car yesterday"]) expect(readChange(s, NOON), s).toBeUndefined();
  });
  it("CLS-003 finds places in spite of spelling", () => {
    const all = [{ name: "Vaishali Nagar" }, { name: "Malviya Nagar" }, { name: "C-Scheme", aliases: ["Ashok Nagar"] }, { name: "Mansarovar" }];
    const m = (s: string) => matchNames(s, all).map((x) => x.name);
    expect(m("vaishali nagar")).toEqual(["Vaishali Nagar"]); expect(m("Vaishali")).toEqual(["Vaishali Nagar"]); expect(m("mansrovar")).toEqual(["Mansarovar"]);
    expect(m("c scheme")).toEqual(["C-Scheme"]); expect(m("nagar")).toHaveLength(3); expect(m("Atlantis")).toEqual([]); expect(m("")).toEqual([]);
  });
});

describe("CLS listing by chat", () => {
  it("CLS-001 CLS-004 CLS-006 CLS-008 a rental flat from the menu to live, with every answer saved", async () => {
    await account();
    const preview = await toPreview();
    expect(preview).toContain("2 BHK Flat for rent in Vaishali Nagar, Jaipur"); expect(preview).toContain("Rent per month: ₹18,000"); expect(preview).toContain("Water: ₹300"); expect(preview).toContain("Photos: 3");
    const l = await listing();
    expect(l).toMatchObject({ status: "draft", monthlyRent: 18000, securityDeposit: 36000, maintenanceMonthly: 1500, negotiable: true, builtUpArea: 1200, bedrooms: 2, floorNo: 0, totalFloors: 5, coveredParking: 1, availableFrom: "2027-02-01", locality: "Vaishali Nagar", address: "B-12, Amrapali Marg", pin: "302021", lat: 26.91 });
    expect(l.description).toContain("Amenities: Lift, Power backup");
    expect((await b.sql`select c.name, c.amount, f.code from listing_charges c join charge_frequencies f on f.id = c.frequency_id order by c.id`)).toEqual([{ name: "Water", amount: 300, code: "monthly" }, { name: "Moving charge", amount: 2000, code: "one_time" }]);
    expect(await last(tap("publish"))).toBe(en.live(l.ref));
    expect((await listing()).status).toBe("active");
  });
  it("CLS-001 a plot for sale: only a plot's questions, the unit is needed, Hindi digits work", async () => {
    await account(); b.geo.at = { lat: 26.91, lng: 75.74 };
    const asked: string[] = [];
    let t = await start("sell");
    const a: [string, Msg][] = [[en.askCategory, await choose("property_categories", "land")], [en.askType, await choose("property_types", "residential_plot")], [en.askPin, tap("skip")], [en.askCity, "Jaipur"], [en.askLocality, "Jagatpura"], [en.askAddress, "Plot 7, Scheme 4"], [en.askPincode, "३०२०१७"],
      [en.detail.plotArea!, "200 gaj"], [en.detail.facingId!, tap("skip")], [en.askPrice, "42 lakh"], [en.askNegotiable, tap("no")], [en.askCharges(true, false), "none"], [en.askAmenities, tap("none")]];
    for (let i = 0; i < 20 && !t.includes(en.askPhotos(0, 3)); i++) {
      asked.push(t);
      if (t === en.detail.plotArea) expect(await last("200")).toContain(en.needUnit);
      t = await last(a.find(([q]) => t.includes(q))![1]);
    }
    expect(asked.join()).not.toMatch(/BHK|bathroom|furnish|deposit|maintenance/i);
    expect(await listing()).toMatchObject({ salePrice: 4_200_000, plotArea: 1800, pin: "302017", negotiable: false, facingId: null, monthlyRent: null });
  });
  it("CLS-002 a draft is picked up again after menu, without repeating skipped questions; or a new one is started", async () => {
    await account(); b.geo.at = { lat: 26.91, lng: 75.74 };
    const some = (await rentFlat()).slice(0, 7);
    expect(await answer(some, await start("rent_out"))).toContain(en.detail.builtUpArea);
    const first = await listing();
    expect(await start("rent_out")).toBe(en.askResume(`${first.ref}, Flat / Apartment, Vaishali Nagar`));
    expect(await last(tap("go"))).toBe(en.detail.builtUpArea);
    await b.say("menu"); await b.say(tap("sell"));
    expect(await last(tap("new"))).toBe(`${en.tip}\n\n${en.askCategory}`);
    expect(await b.sql`select 1 from listings`).toHaveLength(2);
  });
  it("CLS-002 back undoes the last answers one by one, also skipped ones, and does not trap anyone", async () => {
    await account(); b.geo.at = { lat: 26.91, lng: 75.74 };
    const all = await rentFlat();
    expect(await last("back")).toBe(en.welcome);                              // nothing in progress: just the menu
    expect(await start("rent_out")).toContain(en.tip);
    expect(await last("back")).toBe(`${en.noBack}\n\n${en.askCategory}`);
    await answer(all.slice(0, 14), await last("hello"));
    expect(await last(await choose("construction_statuses", "under_construction"))).toBe(en.detail.possessionDate);
    expect(await last("back")).toBe(en.detail.constructionStatusId);
    expect(await last("पीछे")).toBe(en.detail.furnishingId);
    for (const q of [en.detail.coveredParking, en.detail.totalFloors, en.detail.floorNo, en.detail.bathrooms, en.detail.bedrooms, en.detail.builtUpArea, en.askPincode, en.askAddress, en.askLocality, en.askCity]) expect(await last("back")).toContain(q);
    expect(await last("back")).toBe(en.askPin);                               // it was skipped
    expect(await listing()).toMatchObject({ bedrooms: null, address: null, locality: null });
    expect(await answer(all, en.askPin)).toBe(en.askPhotos(0, 3));
    expect(await listing()).toMatchObject({ bedrooms: 2, address: "B-12, Amrapali Marg" });
    await album(3); await b.say(tap("done"));
    expect(await last("back")).toContain(en.morePhotos(3));
  });
  it("CLS-002 a wrong answer explains itself and changes nothing; the web form's rules apply", async () => {
    await account(); b.geo.at = { lat: 26.91, lng: 75.74 };
    const all = await rentFlat();
    await answer(all.slice(0, 10), await start("rent_out"));
    expect(await last("3")).toBe(en.detail.totalFloors);
    expect(await last("2")).toContain("Floor cannot be above the total floors");
    expect((await listing()).totalFloors).toBeNull();
    await answer(all.slice(11, 16), await last("4"));
    expect(await last("on request")).toContain(en.needPrice);
    expect(await last("18")).toContain(en.priceSmall("₹18"));
  });
  it("CLS-003 a location pin fills locality and PIN code; an unknown place is asked for", async () => {
    await account();
    b.geo.around = { names: ["Vaishali Nagar", "Jaipur Municipal Corporation"], pin: "302021" };
    const a = (await rentFlat()).slice(0, 2);
    await answer(a, await start("rent_out"));
    expect(await last("somewhere")).toContain(en.pinHow);
    expect(await last({ type: "location", location: { latitude: 26.912, longitude: 75.741 } })).toBe(`${en.foundPlace("Vaishali Nagar, Jaipur")}\n\n${en.askAddress}`);
    expect(await last("B-12, Amrapali Marg")).toBe(en.detail.builtUpArea);
    expect(await listing()).toMatchObject({ locality: "Vaishali Nagar", pin: "302021", lat: 26.912 });
    b.geo.around = { names: ["Somewhere", "Jaipur"] };
    await b.say("menu"); await b.say(tap("rent_out")); await answer(a, await last(tap("new")));
    expect(await last({ type: "location", location: { latitude: 26.8, longitude: 75.8 } })).toBe(en.askLocality);     // the city is known
    expect(await last({ type: "text", text: { body: "Atlantis" } })).toContain(en.localityUnknown);
    const [r] = await b.say("nagar");
    expect(textOf(r)).toContain(en.whichLocality); expect(idsOf(r).length).toBeGreaterThan(1);
    expect(await last(tap(idsOf(r)[0]))).toBe(en.askAddress);
  });
  it("CLS-003 when the address cannot be placed on the map, the pin is asked for and cannot be skipped", async () => {
    await account();
    const t = await answer((await rentFlat()).slice(0, 7).filter(([q]) => q !== en.askPin), await (async () => { await answer((await rentFlat()).slice(0, 2), await start("rent_out")); return last(tap("skip")); })());
    expect(t).toBe(en.askPin);
    expect(await last("skip")).toContain(en.pinHow);
    expect(await last({ type: "location", location: { latitude: 26.9, longitude: 75.7 } })).toBe(en.detail.builtUpArea);
  });
  it("CLS-005 an album gets one answer; blurry and repeated photos are refused with the reason; 3 are needed", async () => {
    await account(); b.geo.at = { lat: 26.91, lng: 75.74 };
    await answer(await rentFlat(), await start("rent_out"));
    const same = await jpeg();
    for (const f of [same, same, await jpeg()]) await b.post(b.message(await photo(f)));
    const from = b.sent.length; await b.run();
    expect(b.sent.length - from).toBe(1);
    const t = textOf(b.sent.at(-1)!.message);
    expect(t).toContain(en.photosAdded(2)); expect(t).toContain(en.photoRefused("This photo is already on this listing")); expect(t).toContain(en.askPhotos(2, 3));
    expect(await last("done")).toContain(en.photosFew);
    expect(await album(1)).toEqual([`${en.photosAdded(1)}\n\n${en.morePhotos(3)}`]);
    expect(await last({ type: "video", video: { id: "v" } })).toContain(en.videoOnWeb);
  });
  it("CLS-005 a photo WhatsApp cannot hand over: tried again when Meta is down, asked for again when it is gone", async () => {
    await account(); b.geo.at = { lat: 26.91, lng: 75.74 };
    await answer(await rentFlat(), await start("rent_out"));
    expect(await last({ type: "image", image: { id: "gone" } })).toContain(en.photoLost);
    const file = await jpeg(); b.files.set("slow", new SendError("503", true));
    await b.say({ type: "image", image: { id: "slow" } });
    b.files.set("slow", file); await b.pass(2 * MIN);
    expect(textOf(b.sent.at(-1)!.message)).toContain(en.photosAdded(1));
  });
  it("CLS-006 the preview can be changed in plain words, before anything is live", async () => {
    await account(); await toPreview();
    expect(await last(tap("change"))).toContain(en.changeHow);
    expect(await last("rent 20000")).toContain("Rent per month: ₹20,000");
    expect(await last("title Sunny 2 BHK near Amrapali Circle")).toContain("Sunny 2 BHK near Amrapali Circle");
    expect(await last("price 42 lakh")).toContain(en.onlySale);
    const l = await listing();
    expect(l).toMatchObject({ status: "draft", monthlyRent: 20000 });
    expect(await last(tap("later"))).toBe(en.savedForLater(l.ref));
    expect((await listing()).status).toBe("draft");
  });
  it("CLS-008 flagged photos go to the team only after a yes; the decision comes back on WhatsApp", async () => {
    await account(); b.geo.ai = true; await toPreview();
    const t = await last(tap("publish"));
    expect(t).toContain("Photo 1: possibly AI-generated: looks drawn"); expect((await listing()).status).toBe("draft");
    expect(await last(tap("no"))).toContain("Here is your listing");
    await b.say(tap("publish"));
    const l = await listing();
    expect(await last(tap("yes"))).toBe(en.inReview(l.ref)); expect((await listing()).status).toBe("in_review");
    const cookie = await admin();
    expect((await post(`/admin/listings/${l.id}/reject`, { reasons: ["Images are not correct"], note: "Send real photos" }, cookie)).statusCode).toBe(200);
    await b.bot.minute(); await b.run();
    expect(textOf(b.sent.at(-1)!.message)).toContain("Images are not correct; Send real photos");
    await b.say("my listings");
    expect(await last(tap(String(l.id)))).toContain(en.sentBack("Images are not correct; Send real photos"));
    await b.say(tap("publish")); await b.say(tap("yes"));
    expect((await listing()).status).toBe("in_review");
    expect((await post(`/admin/listings/${l.id}/approve`, {}, cookie)).statusCode).toBe(200);
    await b.bot.minute(); await b.run();
    expect(textOf(b.sent.at(-1)!.message)).toBe(`Your listing ${l.ref} was checked and is now live.`);
  });
  it("CLS-001 stops at once when the account is no longer approved, or the draft was finished on the web", async () => {
    await account(); await start("rent_out");
    await b.sql`update users set approval_status = 'pending'`;
    expect(await last(await choose("property_categories", "residential"))).toBe(en.stillWaiting);
    await b.sql`update users set approval_status = 'approved'`;
    await b.say("menu"); await b.say(tap("rent_out")); await b.say(tap("go"));
    await b.sql`delete from listings`;
    expect(await last(await choose("property_categories", "residential"))).toBe(en.notDraft);
  });
});

describe("LST-021 LST-022 LST-024 possible duplicates in chat", () => {
  /** A second complete flat at the same address, 2 BHK for ₹20,000. */
  async function second(who?: Who) {
    const a = (await rentFlat()).map(([q, r]) => [q, q === en.askRent ? "20000" : r] as [string, Msg]);
    await b.say("menu", who); b.geo.at = { lat: 26.91, lng: 75.74 };
    expect(await answer(a, await last(tap("rent_out"), who), who)).toBe(en.askPhotos(0, 3));
    await album(3, who); await b.say(tap("done"), who);
    return b.say(tap("publish"), who);
  }
  it("LST-022 a person's own listing at the address is compared first; it goes to the team only after 'I checked'", async () => {
    await account(); await toPreview(); await b.say(tap("publish"));
    const first = await listing(), sent = await second(), all = sent.map(textOf).join("\n");
    expect(all).toContain(en.cmpOwn(first.ref)); expect(all).toContain("Monthly rent: ₹20,000 / ₹18,000"); expect(all).toMatch(/Same: Address, Locality/);
    expect(all).toContain(`same address as your listing ${first.ref}`); expect(all).toContain("compare the two");
    expect(sent.at(-1).interactive.action.buttons[0].reply.title).toBe(en.iChecked);
    expect((await listing()).status).toBe("draft");
    expect(await last(tap("no"))).toContain("Here is your listing"); expect((await listing()).status).toBe("draft");
    await b.say(tap("publish")); await b.say(tap("yes"));
    expect((await listing()).status).toBe("in_review");
    expect((await b.sql`select possible_duplicate from listings order by id`).map((r) => r.possibleDuplicate)).toEqual([false, true]);
  });
  it("LST-024 another user's listing: only same or different, never its reference, owner or values", async () => {
    await account(); await toPreview(); await b.say(tap("publish"));
    const first = await listing(), other = { phone: "919800000044", name: "Someone Else" };
    await account("seller", other);
    const all = (await second(other)).map(textOf).join("\n");
    expect(all).toContain(en.cmpOther); expect(all).toMatch(/Different: .*Monthly rent/);
    expect(all).toContain("Possibly duplicate: another listing has this address");
    for (const secret of [first.ref, "18,000", "Priya"]) expect(all).not.toContain(secret);
  });
  it("CLS-009 LST-022 'renew' does not skip the comparison", async () => {
    await account(); await toPreview(); await b.say(tap("publish")); await b.say("rented out");
    const old = await listing();
    await second(); expect((await listing()).status).toBe("active");           // a rented listing does not block (A26)
    await b.say("renew");
    const r = await b.say(tap("yes"));
    expect(r.map(textOf).join()).toContain("compare the two"); expect((await listing(old.id)).status).toBe("rented");
    expect(await last(tap("no"))).toBe(en.notChanged); expect((await listing(old.id)).status).toBe("rented");
    await b.say("renew"); await b.say(tap("yes"));
    expect(await last(tap("yes"))).toBe(en.inReview(old.ref)); expect((await listing(old.id)).status).toBe("in_review");
  });
});

describe("CLS-007 a broker needs the owner's yes", () => {
  const broker = { phone: "919812345678" }, owner = { phone: "919899988877", name: "Ramesh Gupta" };
  async function toOwner() {
    await account("broker", broker); b.geo.at = { lat: 26.91, lng: 75.74 };
    await b.say("menu", broker); const t = await last(tap("lister"), broker);
    expect(t).toBe(`${en.tip}\n\n${en.askPurpose}`);
    const a: [string, Msg][] = [[en.askPurpose, await choose("listing_purposes", "rent")], [en.askCharges(false, true), "Brokerage 18000"], [en.askOwnerName, "Ramesh Gupta"], ...(await rentFlat())];
    expect(await answer(a, t, broker)).toBe(en.askOwnerMobile);
    expect(await last("9812345678", broker)).toContain(en.ownerNotYou);
    expect(await last("98999 88877", broker)).toBe(en.askPhotos(0, 3));
    await album(3, broker);
    const link = await last(tap("done"), broker);
    expect(link).toContain("https://wa.me/911400000000?text=OWNER%20"); expect(link).toContain("ending 8877");
    return /OWNER%20(\w{8})/.exec(link)![1];
  }
  it("CLS-007 the owner agrees from their own number; only then can it be published", async () => {
    const code = await toOwner();
    expect(await last(tap("check"), broker)).toContain(en.ownerWaiting);
    expect(await last(`OWNER ${code}`, { phone: "919800000055" })).toBe(en.ownerWrongNumber("8877"));
    const ask = await last(`Owner ${code}`, owner);
    expect(ask).toContain("Ravi Mehta (Mehta Homes)"); expect(ask).toContain("Rent per month: ₹18,000");
    expect(await last(tap("yes"), owner)).toBe(en.ownerThanksYes);
    expect(await last(`OWNER ${code}`, owner)).toBe(en.ownerLinkOld);
    await b.bot.minute(); await b.run();
    expect(textOf(b.sent.at(-1)!.message)).toContain("has agreed to your listing");
    expect(await last(tap("check"), broker)).toContain(en.ownerAgreed);
    await b.say(tap("publish"), broker);
    expect(await listing()).toMatchObject({ status: "active", ownerName: "Ramesh Gupta", ownerMobile: "9899988877", ownerAuthorised: true });
  });
  it("CLS-007 when the owner says no it stays a draft; the broker is told and can ask again with a new code", async () => {
    const code = await toOwner();
    await b.say(`OWNER ${code}`, owner);
    expect(await last(tap("no"), owner)).toBe(en.ownerThanksNo);
    await b.bot.minute(); await b.run();
    expect(textOf(b.sent.at(-1)!.message)).toContain("did not agree");
    expect(await last(tap("check"), broker)).toContain(en.ownerSaidNo);
    const again = await last(tap("again"), broker);
    expect(again).toContain("wa.me"); expect(again).not.toContain(code);
    expect((await listing()).status).toBe("draft");
  });
});

describe("CLS-009 CLS-010 after it is live", () => {
  const live = async () => { await account(); await toPreview(); await b.say(tap("publish")); return listing(); };
  it("CLS-009 'change rent to 18500' asks once, then shows at once; 'no' changes nothing", async () => {
    const l = await live();
    expect(await last("change rent to 18500")).toBe(en.askChange(l.ref, "Rent per month: ₹18,500"));
    expect((await listing()).monthlyRent).toBe(18000);
    expect(await last(tap("yes"))).toBe(en.savedLive(l.ref));
    expect(await listing()).toMatchObject({ monthlyRent: 18500, status: "active" });
    await b.say("deposit 1"); expect(await last(tap("no"))).toBe(en.notChanged);
    expect((await listing()).securityDeposit).toBe(36000);
  });
  it("CLS-009 'rented out' hides it at once; 'renew' brings it back; the menu question does not get in the way", async () => {
    const l = await live(); await b.say("hi");
    expect(await last("rented out")).toBe(en.statusNow(l.ref, "Rented"));
    expect((await listing()).status).toBe("rented");
    expect(await last("renew")).toContain(en.status.active);
    await b.say(tap("yes")); expect((await listing()).status).toBe("active");
    expect(await last("sold")).toBe(en.nothingToChange);              // it is for rent
  });
  it("CLS-009 with several listings it asks which one", async () => {
    const l = await live();
    await b.sql`insert into listings (user_id, status_id, purpose_id, title) select user_id, status_id, purpose_id, 'Second home' from listings`;
    await b.sql`insert into listing_pricing (listing_id, monthly_rent) select max(id), 9000 from listings`;
    const [q] = await b.say("rented");
    expect(textOf(q)).toBe(en.whichListing); expect(idsOf(q)).toHaveLength(2);
    expect(await last(tap(String(l.id)))).toBe(en.statusNow(l.ref, "Rented"));
    expect((await b.sql`select s.code from listings l join listing_statuses s on s.id = l.status_id order by l.id`).map((r) => r.code)).toEqual(["rented", "active"]);
  });
  it("CLS-009 other people's listings are never touched or shown", async () => {
    const l = await live(), other = { phone: "919800000044" };
    await account("seller", other);
    expect(await last("rent 1000", other)).toBe(en.nothingToChange);
    expect(await last("my listings", other)).toBe(en.noListings);
    expect((await listing(l.id)).monthlyRent).toBe(18000);
    expect(await last("rent 1000", { phone: "919800000045" })).toBe(en.welcome);       // no account: just a hello
  });
  it("CLS-010 my listings shows status and details", async () => {
    const l = await live();
    const [q] = await b.say("my listings");
    expect(textOf(q)).toBe(en.yourListings);
    const t = await last(tap(String(l.id)));
    expect(t).toContain(`${l.ref}: Live`); expect(t).toContain("₹18,000"); expect(t).toContain(en.changeHow);
  });
  it("CLS-001 the whole listing works in Hindi, inside WhatsApp's limits", async () => {
    await account(); await b.sql`update wa_contacts set language = 'hi'`; b.geo.at = { lat: 26.91, lng: 75.74 };
    const hi = T.hi, tr = new Map<string, string>(Object.entries(en).flatMap(([k, v]) => (typeof v === "string" ? [[v, (hi as any)[k]] as [string, string]] : [])));
    for (const [k, v] of Object.entries(en.detail)) tr.set(v!, (hi.detail as any)[k]);
    tr.set(en.askCharges(false, false), hi.askCharges(false, false));
    const a = (await rentFlat()).map(([q, r]) => [tr.get(q)!, r] as [string, Msg]);
    expect(await answer(a, await start("rent_out"))).toBe(hi.askPhotos(0, 3));
    await album(3); expect(await last("हो गया")).toContain("₹18,000");
    expect(await last(tap("publish"))).toBe(hi.live((await listing()).ref));
  });
});
