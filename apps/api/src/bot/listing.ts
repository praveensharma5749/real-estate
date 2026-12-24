import { randomInt } from "node:crypto";
import { AREA_KEYS, ListingInput, MIN_IMAGES, formatINR, type DetailKey } from "@re/shared";
import { ZodError } from "zod";
import { addPhoto } from "../addPhoto.js";
import { bestPin } from "../geocode.js";
import { FieldErrors, checkPublish, load, prepare, save } from "../listings.js";
import { codeOf, idOf, loadMeta, type Meta } from "../meta.js";
import { changeStatus, publishListing, type PublishResult } from "../publish.js";
import { ownerReview } from "../review.js";
import { Again, begin, buttons, pick, text, type Flow, type Flows, type Step, type StepCtx, type Turn } from "./engine.js";
import { digits, isNone, matchNames, readArea, readChange, readCharges, readCount, readDate, readMobile, readMoney, type Change } from "./parse.js";
import { planNotification } from "./notify.js";
import { accountOf, type Account } from "./signup.js";
import type { Input, Option, Reply } from "./types.js";
import { SendError } from "./whatsapp.js";

/** Listing by chat (CHG-012). The draft in the database is the state: what is still missing decides the next question. */

const say = (i: Input) => (i.type === "text" ? i.text.trim() : "");
const short = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join("") + "…" : s);
/** Hindi names for the short lists people choose from; anything else keeps its English name. */
const HI: Record<string, string> = {
  residential: "रहने के लिए", commercial: "दुकान / ऑफ़िस", land: "ज़मीन / प्लॉट",
  flat: "फ़्लैट", builder_floor: "बिल्डर फ़्लोर", independent_house: "मकान", villa: "विला", studio: "स्टूडियो", penthouse: "पेंटहाउस",
  office: "ऑफ़िस", shop: "दुकान / शोरूम", warehouse: "गोदाम", coworking: "को-वर्किंग", residential_plot: "रिहायशी प्लॉट", commercial_plot: "कमर्शियल प्लॉट", agricultural_land: "खेती की ज़मीन",
  unfurnished: "बिना फ़र्निश", semi_furnished: "सेमी-फ़र्निश्ड", fully_furnished: "पूरा फ़र्निश्ड", ready_to_move: "तैयार है", under_construction: "बन रहा है",
  north: "उत्तर", north_east: "उत्तर-पूर्व", east: "पूर्व", south_east: "दक्षिण-पूर्व", south: "दक्षिण", south_west: "दक्षिण-पश्चिम", west: "पश्चिम", north_west: "उत्तर-पश्चिम",
};
const nameOf = (c: StepCtx, x: { code: string; name: string }) => (c.lang === "hi" ? HI[x.code] ?? x.name : x.name);

// ---------------------------------------------------------------- the draft
interface Draft { meta: Meta; id: number; account: Account; input: ListingInput; purpose: "sale" | "rent" | "lease" | null; skipped: Set<string>; status: string | null }
const metaOf = async (c: StepCtx) => (c.meta ??= await loadMeta(c.sql));
async function draft(c: StepCtx): Promise<Draft> {
  const meta = await metaOf(c), id = c.answers.id as number, account = (await accountOf(c))!;
  const [l] = await c.sql`select l.status_id, d.skipped from listings l left join chat_drafts d on d.listing_id = l.id where l.id = ${id} and l.user_id = ${account.id}`;
  const input = await load(c.sql, meta, id);
  return { meta, id, account, input, purpose: codeOf(meta.purposes, input.basic.purposeId) as Draft["purpose"], skipped: new Set(l.skipped ?? []), status: codeOf(meta.statuses, l.statusId) };
}
/** Saves one answer with the web form's own rules. Returns what is wrong, if anything. */
async function put(c: StepCtx, change: (i: ListingInput, d: Draft) => void): Promise<Again | null> {
  await c.sql`select 1 from listings where id = ${c.answers.id} for update`;        // the property owner may be confirming at this moment
  const d = await draft(c);
  change(d.input, d);
  try { await save(c.sql, d.meta, d.id, await prepare(c.sql, d.meta, ListingInput.parse(d.input), d.account.role)); return null; }
  catch (e) {
    const m = e instanceof FieldErrors ? e.errors[0].message : e instanceof ZodError ? e.issues[0].message : null;
    if (m === null) throw e;
    return new Again(c.t.notSaved(m));
  }
}
const skip = (c: StepCtx, item: string) => c.sql`insert into chat_drafts (listing_id, skipped) values (${c.answers.id}, ${[item]})
  on conflict (listing_id) do update set skipped = array_append(array_remove(chat_drafts.skipped, ${item}), ${item})`;

const typeOf = (d: Draft) => d.meta.types.find((t) => t.id === d.input.basic.typeId);
const photoCount = async (c: StepCtx) => (await c.sql`select count(*)::int as n from listing_images where listing_id = ${c.answers.id}`)[0].n as number;
/** Optional details worth a question (CLS-004); the rest can be added on the web. */
const ASK: Record<"sale" | "rent" | "lease", DetailKey[]> = { sale: ["ageYears", "facingId", "coveredParking", "possessionDate"], rent: ["availableFrom", "coveredParking"], lease: ["availableFrom"] };

/** CLS-002: the first thing still missing. */
async function nextStep(c: StepCtx): Promise<string> {
  let d = await draft(c);
  const b = d.input.basic, l = d.input.location, p = d.input.pricing, open = (k: string) => !d.skipped.has(k);
  if (!b.purposeId) return "purpose";
  if (!b.typeId) return b.categoryId ? "type" : "category";
  if (l.lat === undefined && open("pin")) return "pin";
  if (!l.localityId) return c.answers.cityId ? "locality" : "city";
  if (!l.address) return "address";
  if (!l.pin) return "pincode";
  if (l.lat === undefined) {
    // LST-018: place the pin from the address; if that fails, the pin has to be sent
    const found = c.answers.pinTried ? null : await bestPin(c.sql, c.svc.app.geocoder, { localityId: l.localityId, address: l.address, pin: l.pin }, c.svc.log);
    c.answers.pinTried = true;
    if (!found?.pin) return "pin";
    await put(c, (i) => { i.location.lat = found.pin!.lat; i.location.lng = found.pin!.lng; });
    c.note = c.t.pinPlaced;
    d = await draft(c);
  }
  const building = d.input.details.constructionStatusId === idOf(d.meta.constructionStatuses, "under_construction");
  for (const f of typeOf(d)!.fields) {
    const k = f.key as DetailKey;
    if (d.input.details[k] !== undefined) continue;
    if (k === "possessionDate" ? building : f.required || (ASK[d.purpose!].includes(k) && open(k) && !(k === "ageYears" && building))) return k;
  }
  if (d.purpose === "sale") { if (!p.salePrice) return "salePrice"; }
  else {
    if (!p.monthlyRent) return "monthlyRent";
    if (p.securityDeposit === undefined) return "securityDeposit";
    if (d.purpose === "lease" && !p.leasePeriodMonths) return "leasePeriod";
  }
  if (p.maintenanceMonthly === undefined && !p.maintenanceIncluded && codeOf(d.meta.categories, d.input.basic.categoryId) !== "land") return "maintenance";
  if (p.negotiable === undefined) return "negotiable";
  if (!p.charges.length && open("charges")) return "charges";
  if (!d.input.amenityIds.length && open("amenities")) return "amenities";
  if (d.account.role === "broker") {
    if (!d.input.owner.ownerName) return "ownerName";
    if (!d.input.owner.ownerMobile) return "ownerMobile";
  }
  if (!c.answers.photosDone || (await photoCount(c)) < MIN_IMAGES) return "photos";
  if (d.account.role === "broker" && !d.input.owner.ownerAuthorised) return "ownerOk";
  return "preview";
}

// ---------------------------------------------------------------- kinds of question
/** A question whose answer goes straight into the draft. `read` returns the change to make, undefined or Again. */
function field(ask: Step["ask"], read: (i: Input, c: StepCtx) => unknown): Step {
  return {
    ask,
    async read(i, c) {
      const r = await read(i, c);
      if (typeof r !== "function") return r;
      return (await put(c, r as (i: ListingInput, d: Draft) => void)) ?? true;
    },
    next(c) { for (const k of Object.keys(c.answers)) if (c.answers[k] === true && k !== "photosDone" && k !== "pinTried") delete c.answers[k]; return nextStep(c); },
  };
}
const skipOption = (c: StepCtx): Option => ({ id: "skip", title: c.t.skip });
const isSkip = (i: Input, c: StepCtx) => pick(i.type === "text" && /\d/.test(i.text) ? { type: "unsupported" } : i, [skipOption(c)]) === "skip" || /^(skip|छोड़ें)$/iu.test(say(i));
const skipped = async (c: StepCtx, item: string) => { await skip(c, item); return true; };
const list = (t: string, button: string, rows: Option[]): Reply => (rows.length <= 3 ? { type: "buttons", text: t, buttons: rows.map((r) => ({ id: r.id, title: short(r.title, 20) })) }
  : { type: "list", text: t, button, rows: rows.map((r) => ({ ...r, title: short(r.title, 24) })) });
/** A choice from master data. */
function choice(ask: (c: StepCtx) => string, options: (c: StepCtx, d: Draft) => { id: number; code: string; name: string }[], set: (i: ListingInput, id: number) => void, optional?: string): Step {
  const rows = async (c: StepCtx) => { const d = await draft(c); return [...options(c, d).map((x) => ({ id: String(x.id), title: nameOf(c, x) })), ...(optional ? [skipOption(c)] : [])]; };
  return field(async (c) => list(ask(c), c.t.menuButton, await rows(c)), async (i, c) => {
    const id = pick(i, (await rows(c)).map((r) => ({ ...r, title: short(r.title, 24) })));
    if (id === undefined) return undefined;
    return id === "skip" ? skipped(c, optional!) : (x: ListingInput) => set(x, Number(id));
  });
}
const maybeSkip = (c: StepCtx, t: string, optional: boolean): Reply => (optional ? buttons(t, ["skip", c.t.skip]) : text(t));
const required = async (c: StepCtx, k: DetailKey) => typeOf(await draft(c))!.fields.find((f) => f.key === k)?.required ?? false;

function detail(k: DetailKey): Step {
  if (k === "facingId" || k === "furnishingId" || k === "constructionStatusId") {
    const from = { facingId: "facings", furnishingId: "furnishing", constructionStatusId: "constructionStatuses" }[k] as "facings" | "furnishing" | "constructionStatuses";
    return choice((c) => c.t.detail[k]!, (_c, d) => d.meta[from], (i, id) => { i.details[k] = id; }, k === "facingId" ? k : undefined);
  }
  return field(async (c) => maybeSkip(c, c.t.detail[k]!, k !== "possessionDate" && !(await required(c, k))), async (i, c) => {
    if (i.type !== "text" && i.type !== "choice") return undefined;
    if (isSkip(i, c)) return k === "possessionDate" || (await required(c, k)) ? new Again(c.t.needed) : skipped(c, k);
    if (AREA_KEYS.includes(k)) {
      const a = readArea(say(i));
      if (!a) return new Again(c.t.needArea);
      const { meta, input } = await draft(c), id = (code: string) => idOf(meta.areaUnits, code);
      const known = input.details.areaUnitId, typed = a.unit ? id(a.unit) : undefined;
      if (!typed && !known && k === "plotArea") return new Again(c.t.needUnit);
      const factor = (u: number) => meta.areaUnits.find((x) => x.id === u)!.sqFtFactor, unit = known ?? typed ?? id("sq_ft");
      return (x: ListingInput) => { x.details.areaUnitId = unit; x.details[k] = Math.round(a.value * factor(typed ?? unit) / factor(unit) * 100) / 100 as never; };
    }
    if (k === "possessionDate" || k === "availableFrom") {
      const v = readDate(say(i), c.now);
      return v ? (x: ListingInput) => { x.details[k] = v; } : new Again(c.t.needDate);
    }
    const n = readCount(say(i));
    return n === undefined ? new Again(c.t.needNumber) : (x: ListingInput) => { x.details[k] = n as never; };
  });
}

const money = (ask: (c: StepCtx) => string, min: number, set: (i: ListingInput, v: number) => void): Step => field((c) => text(ask(c)), (i, c) => {
  if (i.type !== "text") return undefined;
  const v = readMoney(i.text);
  if (v === undefined) return new Again(c.t.needPrice);
  return v < min ? new Again(c.t.priceSmall(formatINR(v))) : (x: ListingInput) => set(x, v);
});
const yesNo = (c: StepCtx) => [{ id: "yes", title: c.t.yes }, { id: "no", title: c.t.no }];

// ---------------------------------------------------------------- the questions
const purpose = choice((c) => c.t.askPurpose, (c, d) => d.meta.purposes.filter((p) => p.code !== "lease").map((p) => ({ ...p, name: p.code === "sale" ? c.t.sell : c.t.rentOut, code: "" })), (i, id) => { i.basic.purposeId = id; });
const category = choice((c) => c.t.askCategory, (_c, d) => d.meta.categories.filter((k) => d.meta.types.some((t) => t.categoryId === k.id && t.purposeIds.includes(d.input.basic.purposeId!))), (i, id) => { i.basic.categoryId = id; });
const type = choice((c) => c.t.askType, (_c, d) => d.meta.types.filter((t) => t.categoryId === d.input.basic.categoryId && t.purposeIds.includes(d.input.basic.purposeId!)), (i, id) => { i.basic.typeId = id; });

/** CLS-003: a location pin fills locality, city and PIN code when the map knows them. */
const pin: Step = field((c) => maybeSkip(c, c.t.askPin, !c.answers.pinTried), async (i, c) => {
  if (isSkip(i, c) && !c.answers.pinTried) return skipped(c, "pin");
  if (i.type !== "location") return new Again(c.t.pinHow);
  const place = await placeAt(c, i.lat, i.lng);
  if (place?.cityId) c.answers.cityId = place.cityId;
  if (place?.localityId) c.note = c.t.foundPlace(place.label!);
  return (x: ListingInput) => {
    x.location.lat = i.lat; x.location.lng = i.lng;
    if (place?.localityId && !x.location.localityId) x.location.localityId = place.localityId;
    if (place?.pin && !x.location.pin) x.location.pin = place.pin;
  };
});
async function placeAt(c: StepCtx, lat: number, lng: number) {
  try {
    const r = await c.svc.app.geocoder.reverse?.({ lat, lng });
    if (!r) return null;
    const names = new Set(r.names.map((n) => n.toLowerCase()));
    const rows = await c.sql`select l.id, l.name, l.aliases, c.id as city_id, c.name as city from localities l join cities c on c.id = l.city_id where l.is_active and c.is_active`;
    const inCity = rows.filter((x) => r.names.some((n) => n.toLowerCase().includes(String(x.city).toLowerCase())));
    const hit = inCity.find((x) => [x.name, ...x.aliases].some((n: string) => names.has(n.toLowerCase())));
    return { cityId: inCity[0]?.cityId as number | undefined, localityId: hit?.id as number | undefined, label: hit && `${hit.name}, ${hit.city}`, pin: r.pin };
  } catch (err) { c.svc.log.warn({ err }, "reverse geocoder failed"); return null; }
}
const cities = (c: StepCtx) => c.sql`select id, name from cities where is_active order by name` as unknown as Promise<{ id: number; name: string }[]>;
const city: Step = {
  ask: (c) => text(c.t.askCity),
  async read(i, c) {
    if (i.type !== "text") return undefined;
    const all = await cities(c), hit = matchNames(i.text, all);
    if (hit.length !== 1) return new Again(c.t.cityUnknown(all.map((x) => x.name).join(", ")));
    c.answers.cityId = hit[0].id;
    return true;
  },
  next: nextStep,
};
const locality: Step = field(async (c) => {
  const near = c.answers.near as number[] | undefined;
  if (!near) return text(c.t.askLocality);
  const rows = await c.sql`select id, name from localities where id = any(${near}::int[]) order by name`;
  return list(c.t.whichLocality, c.t.menuButton, rows.map((r) => ({ id: String(r.id), title: r.name })));
}, async (i, c) => {
  const all = await c.sql`select id, name, aliases from localities where city_id = ${c.answers.cityId} and is_active` as unknown as { id: number; name: string; aliases: string[] }[];
  const near = c.answers.near as number[] | undefined, set = (id: number) => { delete c.answers.near; return (x: ListingInput) => { x.location.localityId = id; }; };
  if (i.type === "choice") return near?.includes(Number(i.id)) ? set(Number(i.id)) : undefined;
  if (i.type !== "text") return undefined;
  const hits = matchNames(i.text, all);
  if (hits.length === 1) return set(hits[0].id);
  delete c.answers.near;
  if (hits.length > 1) { c.answers.near = hits.slice(0, 10).map((x) => x.id); return new Again(c.t.severalPlaces); }
  return new Again(c.t.localityUnknown);
});
const address = field((c) => text(c.t.askAddress), (i, c) => (i.type !== "text" ? undefined
  : say(i).length < 5 || say(i).length > 300 ? new Again(c.t.length(5, 300)) : (x: ListingInput) => { x.location.address = say(i).replace(/\s+/g, " "); }));
const pincode = field((c) => text(c.t.askPincode), (i, c) => {
  const v = digits(say(i)).replace(/\s/g, "");
  return /^[1-9]\d{5}$/.test(v) ? (x: ListingInput) => { x.location.pin = v; } : new Again(c.t.badPincode);
});

const deposit = field((c) => text(c.t.askDeposit), (i, c) => {
  if (i.type !== "text") return undefined;
  if (isNone(i.text)) return (x: ListingInput) => { x.pricing.securityDeposit = 0; };
  const months = /^\D*(\d{1,2})\s*(month|months|mahine|mahina|महीने|महीना)/iu.exec(digits(i.text)), v = readMoney(i.text);
  if (months) return (x: ListingInput) => { x.pricing.securityDeposit = Number(months[1]) * x.pricing.monthlyRent!; };
  return v === undefined || v < 100 ? new Again(c.t.needDeposit) : (x: ListingInput) => { x.pricing.securityDeposit = v; };
});
const leasePeriod = field((c) => text(c.t.askLease), (i, c) => {
  const n = readCount(say(i));
  return n ? (x: ListingInput) => { x.pricing.leasePeriodMonths = n; } : new Again(c.t.needNumber);
});
const maintenance = field(async (c) => buttons(c.t.askMaintenance, ...((await draft(c)).purpose === "sale" ? [] : [["included", c.t.included] as [string, string]]), ["none", c.t.none1]), (i, c) => {
  const id = pick(i.type === "text" && /\d/.test(i.text) ? { type: "unsupported" } : i, [{ id: "included", title: c.t.included }, { id: "none", title: c.t.none1 }]);
  if (id === "included") return (x: ListingInput) => { x.pricing.maintenanceIncluded = true; };
  if (id === "none" || isNone(say(i))) return (x: ListingInput) => { x.pricing.maintenanceMonthly = 0; };
  const v = readMoney(say(i));
  return v === undefined ? new Again(c.t.needPrice) : (x: ListingInput) => { x.pricing.maintenanceMonthly = v; };
});
const negotiable = field(async (c) => ({ type: "buttons", text: (await draft(c)).purpose === "sale" ? c.t.askNegotiable : c.t.askRentNegotiable, buttons: yesNo(c) }), (i, c) => {
  const id = pick(i, yesNo(c));
  return id && ((x: ListingInput) => { x.pricing.negotiable = id === "yes"; });
});
/** SON-04, BRK-04: brokerage and every other cost, in one answer. */
const charges = field(async (c) => { const d = await draft(c); return buttons(c.t.askCharges(d.purpose === "sale", d.account.role === "broker"), ["none", c.t.none1]); }, async (i, c) => {
  if (pick(i, [{ id: "none", title: c.t.none1 }]) || isNone(say(i))) return skipped(c, "charges");
  const all = i.type === "text" ? readCharges(i.text) : undefined;
  if (!all) return new Again(c.t.chargesHow);
  return (x: ListingInput, d: Draft) => { x.pricing.charges = all.map((a) => ({ name: a.name, amount: a.amount, frequencyId: idOf(d.meta.chargeFrequencies, a.frequency) })); };
});
const amenitiesFor = (d: Draft) => d.meta.amenityGroups.flatMap((g) => g.amenities).filter((a) => a.categoryIds.includes(d.input.basic.categoryId!));
const amenities = field(async (c) => buttons(`${c.t.askAmenities}\n\n${amenitiesFor(await draft(c)).map((a, n) => `${n + 1}. ${a.name}`).join("\n")}`, ["none", c.t.none1]), async (i, c) => {
  if (pick(i, [{ id: "none", title: c.t.none1 }]) || isNone(say(i))) return skipped(c, "amenities");
  const all = amenitiesFor(await draft(c)), typed = say(i);
  const numbers = digits(typed).match(/\d+/g)?.map(Number);
  const ids = numbers ? numbers.map((n) => all[n - 1]?.id) : typed.split(/,|\band\b/).map((x) => matchNames(x, all)[0]?.id);
  return ids.length && ids.every(Boolean) ? (x: ListingInput) => { x.amenityIds = ids; } : new Again(c.t.amenitiesHow);
});

// ---------------------------------------------------------------- photos (CLS-005)
const photos: Step = {
  async ask(c) { const n = await photoCount(c); return n >= MIN_IMAGES ? buttons(c.t.morePhotos(n), ["done", c.t.done]) : text(c.t.askPhotos(n, MIN_IMAGES)); },
  async read(i, c) {
    const batch = (c.answers.batch ??= { added: 0, bad: [] }) as { added: number; bad: string[] };
    const isPhoto = i.type === "media" && (i.kind === "photo" || (i.kind === "document" && !!i.mime?.startsWith("image/")));
    if (isPhoto) {
      try {
        const r = await addPhoto(c.svc.app, c.answers.id, c.contact.userId!, await c.svc.client.media(i.mediaId));
        if ("error" in r) { if (!batch.bad.includes(r.error)) batch.bad.push(r.error); } else batch.added++;
      } catch (e) {
        if (!(e instanceof SendError) || e.retry) throw e;                 // tried again later by the runner
        batch.bad.push(c.t.photoLost);
      }
      if (c.more) return new Again("…");                                   // not sent: the last photo of the album answers for all
      delete c.answers.batch;
      return new Again([batch.added ? c.t.photosAdded(batch.added) : "", ...batch.bad.map((b) => c.t.photoRefused(b))].filter(Boolean).join("\n"));
    }
    delete c.answers.batch;
    if (i.type === "media" && i.kind === "video") return new Again(c.t.videoOnWeb);
    const done = pick(i, [{ id: "done", title: c.t.done }]) === "done" || /^(done|हो गया)$/iu.test(say(i));
    if (!done) return undefined;
    if ((await photoCount(c)) < MIN_IMAGES) return new Again(c.t.photosFew);
    c.answers.photosDone = true;
    return true;
  },
  next: nextStep,
};

// ---------------------------------------------------------------- broker listings: the owner's yes (CLS-007)
const ownerName = field((c) => text(c.t.askOwnerName), (i, c) => (i.type !== "text" ? undefined
  : say(i).length < 2 || say(i).length > 100 ? new Again(c.t.length(2, 100)) : (x: ListingInput) => { x.owner.ownerName = say(i); }));
const ownerMobile = field((c) => text(c.t.askOwnerMobile), async (i, c) => {
  const m = readMobile(say(i));
  if (!m) return new Again(c.t.badMobile);
  const [me] = await c.sql`select mobile from users where id = ${c.contact.userId}`;
  return m === me.mobile || c.contact.phone === `91${m}` ? new Again(c.t.ownerNotYou) : (x: ListingInput) => { x.owner.ownerMobile = m; };
});
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** The waiting request for this listing, or a new one. */
async function ownerCode(c: StepCtx, mobile: string): Promise<{ code: string; answer: boolean | null }> {
  const [r] = await c.sql`select code, answer from owner_confirmations where listing_id = ${c.answers.id} and owner_mobile = ${mobile}
    and created_at > ${new Date(c.now.getTime() - 14 * 86_400_000)} order by created_at desc limit 1`;
  if (r && !(r.answer === false && c.answers.askAgain)) return r as { code: string; answer: boolean | null };
  delete c.answers.askAgain;
  const code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  await c.sql`insert into owner_confirmations (code, listing_id, owner_mobile, created_at) values (${code}, ${c.answers.id}, ${mobile}, ${c.now})`;
  return { code, answer: null };
}
const ownerOk: Step = {
  async ask(c) {
    const { input } = await draft(c), r = await ownerCode(c, input.owner.ownerMobile!), end = input.owner.ownerMobile!.slice(-4);
    if (r.answer === false) return buttons(c.t.ownerSaidNo, ["again", c.t.askOwnerAgain], ["later", c.t.later]);
    const line = `OWNER ${r.code}`, link = c.svc.ourNumber ? `https://wa.me/${c.svc.ourNumber}?text=${encodeURIComponent(line)}` : null;
    return buttons(link ? c.t.ownerLink(end, link) : c.t.ownerLine(end, line), ["check", c.t.check], ["later", c.t.later]);
  },
  async read(i, c) {
    const id = pick(i, [{ id: "check", title: c.t.check }, { id: "later", title: c.t.later }, { id: "again", title: c.t.askOwnerAgain }]);
    if (id === "later") return "later";
    if (id === "again") { c.answers.askAgain = true; return new Again(c.t.newOwnerLink); }
    return (await draft(c)).input.owner.ownerAuthorised ? true : new Again(c.t.ownerWaiting);
  },
  async next(c) {
    if (c.answers.ownerOk === "later") { c.answers.end = c.t.savedForLater(await refOf(c)); return null; }
    delete c.answers.ownerOk; c.note = c.t.ownerAgreed;
    return nextStep(c);
  },
};
const refOf = async (c: StepCtx) => (await c.sql`select ref from listings where id = ${c.answers.id}`)[0].ref as string;

/** The property owner's side: opened by "OWNER <code>" from the owner's own number. */
async function ownerRequest(c: StepCtx) {
  const [r] = await c.sql`select o.code, o.listing_id, o.owner_mobile, o.answer, u.id as broker_id, u.full_name, b.agency_name
    from owner_confirmations o join listings l on l.id = o.listing_id join users u on u.id = l.user_id left join broker_profiles b on b.user_id = u.id
    where o.code = ${c.answers.code} and o.created_at > ${new Date(c.now.getTime() - 14 * 86_400_000)}`;
  return r;
}
export const ownerConfirm: Flow = {
  first: "sure",
  async guard(c) {
    const r = await ownerRequest(c);
    if (!r || r.answer !== null) return text(c.t.ownerLinkOld);
    return c.contact.phone === `91${r.ownerMobile}` ? null : text(c.t.ownerWrongNumber(r.ownerMobile.slice(-4)));
  },
  steps: { sure: {
    async ask(c) {
      const r = await ownerRequest(c), meta = await metaOf(c), i = await load(c.sql, meta, r.listingId);
      return { type: "buttons", text: c.t.askOwner(r.agencyName ? `${r.fullName} (${r.agencyName})` : r.fullName, await summary(c, r.listingId, meta, i)), buttons: [{ id: "yes", title: c.t.ownerYes }, { id: "no", title: c.t.ownerNo }] };
    },
    read: (i, c) => { const id = pick(i, [{ id: "yes", title: c.t.ownerYes }, { id: "no", title: c.t.ownerNo }]); return id && (id === "yes" ? "yes" : "no"); },
    async next(c) {
      const r = await ownerRequest(c), yes = c.answers.sure === "yes";
      await c.sql`select 1 from listings where id = ${r.listingId} for update`;
      await c.sql`update owner_confirmations set answer = ${yes}, answered_at = ${c.now} where code = ${r.code}`;
      if (yes) await c.sql`update listing_owner_details set owner_authorised = true where listing_id = ${r.listingId} and owner_mobile = ${r.ownerMobile}`;
      const [l] = await c.sql`select ref from listings where id = ${r.listingId}`;
      const [broker] = await c.sql`select id from wa_contacts where user_id = ${r.brokerId}`;
      if (broker) await planNotification(c.sql, { contactId: broker.id, template: yes ? "owner_agreed" : "owner_refused", params: [l.ref], dedupeKey: `owner:${r.code}` });
      return null;
    },
  } },
  finish: (c) => text(c.answers.sure === "yes" ? c.t.ownerThanksYes : c.t.ownerThanksNo),
};

// ---------------------------------------------------------------- preview and publish (CLS-006, CLS-008)
async function placeName(c: StepCtx, localityId: number | undefined) {
  const [p] = localityId ? await c.sql`select l.name, c.name as city from localities l join cities c on c.id = l.city_id where l.id = ${localityId}` : [];
  return p ? `${p.name}, ${p.city}` : "";
}
const typeName = (meta: Meta, i: ListingInput) => (meta.types.find((t) => t.id === i.basic.typeId)?.name ?? "Property").split(" / ")[0];
async function summary(c: StepCtx, id: number, meta: Meta, i: ListingInput): Promise<string> {
  const p = i.pricing, d = i.details, rs = (n: number) => formatINR(n), unit = meta.areaUnits.find((u) => u.id === d.areaUnitId)?.shortName ?? "";
  const [{ n }] = await c.sql`select count(*)::int as n from listing_images where listing_id = ${id}`;
  const nm = (l: { id: number; code: string; name: string }[], v?: number) => { const x = l.find((y) => y.id === v); return x ? nameOf(c, x) : null; };
  return [
    i.basic.title ?? typeName(meta, i),
    `${c.t.sum.place}: ${[i.location.address, await placeName(c, i.location.localityId), i.location.pin].filter(Boolean).join(", ")}`,
    p.salePrice ? `${c.t.sum.price}: ${rs(p.salePrice)}` : p.monthlyRent ? `${c.t.sum.rent}: ${rs(p.monthlyRent)}` : null,
    p.securityDeposit !== undefined ? `${c.t.sum.deposit}: ${rs(p.securityDeposit)}` : null,
    p.maintenanceIncluded ? `${c.t.sum.maintenance}: ${c.t.included}` : p.maintenanceMonthly ? `${c.t.sum.maintenance}: ${rs(p.maintenanceMonthly)}` : null,
    ...p.charges.map((x) => `${x.name}: ${rs(x.amount)}`),
    [d.bedrooms !== undefined ? `${d.bedrooms} BHK` : null, d.builtUpArea ? `${d.builtUpArea} ${unit}` : d.plotArea ? `${d.plotArea} ${unit}` : null,
      d.floorNo !== undefined ? `${c.t.sum.floor} ${d.floorNo}${d.totalFloors ? `/${d.totalFloors}` : ""}` : null, nm(meta.furnishing, d.furnishingId), nm(meta.constructionStatuses, d.constructionStatusId)].filter(Boolean).join(" · ") || null,
    d.availableFrom ? `${c.t.sum.from}: ${d.availableFrom}` : null,
    `${c.t.sum.photos}: ${n}`,
  ].filter(Boolean).join("\n");
}
/** CLS-006: title and description from the answers. A fixed pattern for now; AI writing can replace it later. */
async function writeUp(c: StepCtx) {
  const d = await draft(c);
  if (d.input.basic.title && d.input.basic.title.length >= 10 && d.input.basic.description) return;
  const place = await placeName(c, d.input.location.localityId), x = d.input.details;
  const what = `${x.bedrooms ? `${x.bedrooms} BHK ` : ""}${typeName(d.meta, d.input)}`, how = d.purpose === "sale" ? "for sale" : d.purpose === "rent" ? "for rent" : "for lease";
  const nm = (l: { id: number; name: string }[], v?: number) => l.find((y) => y.id === v)?.name.toLowerCase();
  const facts = [x.builtUpArea ? `${x.builtUpArea} ${d.meta.areaUnits.find((u) => u.id === x.areaUnitId)?.shortName} built-up` : null, nm(d.meta.furnishing, x.furnishingId), nm(d.meta.constructionStatuses, x.constructionStatusId),
    x.floorNo !== undefined && x.totalFloors ? `floor ${x.floorNo} of ${x.totalFloors}` : null].filter(Boolean).join(", ");
  const has = amenitiesFor(d).filter((a) => d.input.amenityIds.includes(a.id)).map((a) => a.name).join(", ");
  await put(c, (i) => {
    if (!i.basic.title || i.basic.title.length < 10) i.basic.title = short(`${what} ${how} in ${place}`, 100);
    i.basic.description ??= [`${what} ${how} in ${place}.`, facts && `${facts[0].toUpperCase()}${facts.slice(1)}.`, has && `Amenities: ${has}.`].filter(Boolean).join(" ");
  });
}
const preview: Step = {
  async ask(c) {
    await writeUp(c);
    const d = await draft(c), review = await ownerReview(c.sql, d.id, d.status);
    const head = review ? `${c.t.sentBack([...review.reasons, review.note].filter(Boolean).join("; "))}\n\n` : "";
    return buttons(short(`${head}${c.t.preview(await refOf(c))}\n\n${await summary(c, d.id, d.meta, d.input)}`, 900), ["publish", c.t.publish], ["change", c.t.change], ["later", c.t.later]);
  },
  async read(i, c) {
    const id = pick(i, [{ id: "publish", title: c.t.publish }, { id: "change", title: c.t.change }, { id: "later", title: c.t.later }]);
    if (id === "change") return new Again(c.t.changeHow);
    if (id) return id;
    if (i.type === "media" && i.kind === "photo") return photos.read(i, c);
    const words = /^(title|description)\s*[:-]?\s+(.+)$/isu.exec(say(i)), ch = readChange(say(i), c.now);
    if (words) return (await put(c, (x) => { x.basic[words[1].toLowerCase() as "title" | "description"] = words[2].trim(); })) ?? new Again(c.t.changed);
    if (!ch || ch.kind === "status") return undefined;
    const no = notFor(c, (await draft(c)).purpose, ch);
    return no ?? (await put(c, (x) => change(x, ch))) ?? new Again(c.t.changed);
  },
  async next(c) {
    if (c.answers.preview === "later") { c.answers.end = c.t.savedForLater(await refOf(c)); return null; }
    delete c.answers.preview;
    return outcome(c, await publish(c, false));
  },
};
async function publish(c: StepCtx, confirm: boolean) {
  const d = await draft(c);
  return publishListing(c.sql, d.meta, d.id, d.account, confirm);
}
async function outcome(c: StepCtx, r: PublishResult): Promise<string | null> {
  switch (r.kind) {
    case "changed": c.answers.end = c.t.live(await refOf(c)); return null;
    case "in_review": c.answers.end = c.t.inReview(await refOf(c)); return null;
    case "refused": c.answers.end = r.error; return null;
    case "checking": c.note = c.t.checking; return "preview";
    case "errors": c.note = c.t.notSaved(r.errors[0].message); return nextStep(c);
    case "needs_review": return toReview(c, r);
  }
}
/** Shows why the team has to look, with the comparison of possible duplicates before anything is sent (LST-022, LST-024). */
function toReview(c: StepCtx, r: Extract<PublishResult, { kind: "needs_review" }>): string {
  c.answers.reasons = short(r.reasons.join("\n"), 600);
  c.answers.own = r.ownDuplicate ? "yes" : "no";
  const part = (rows: { label: string }[], word: string) => (rows.length ? `${word}: ${rows.map((x) => x.label).join(", ")}` : null);
  const tables = r.duplicates.map((x) => {
    // Another user's listing: only which details are the same, never its values (D7)
    if (!x.own) return [c.t.cmpOther, part(x.rows.filter((y) => y.same), c.t.cmpSame), part(x.rows.filter((y) => !y.same), c.t.cmpDifferent)];
    const rows = x.rows as { label: string; this: string; other: string; same: boolean }[];
    return [c.t.cmpOwn(x.ref!), part(rows.filter((y) => y.same), c.t.cmpSame), ...rows.filter((y) => !y.same).map((y) => `${y.label}: ${short(y.this, 60)} / ${short(y.other, 60)}`)];
  });
  if (tables.length) c.note = short(tables.map((x) => x.filter(Boolean).join("\n")).join("\n\n"), 4000);
  return "review";
}
const reviewOptions = (c: StepCtx) => [{ id: "yes", title: c.answers.own === "yes" ? c.t.iChecked : c.t.sendIt }, { id: "no", title: c.t.goBack }];
/** In the listing flow "Go back" shows the preview; when changing a finished listing it just stops. */
const reviewStep = (inListing: boolean): Step => ({
  ask: (c) => ({ type: "buttons", text: c.answers.own === "yes" ? c.t.askReviewOwn(c.answers.reasons) : c.t.askReview(c.answers.reasons), buttons: reviewOptions(c) }),
  read: (i, c) => { const id = pick(i, reviewOptions(c)); return id && (id === "yes" ? "yes" : "no"); },
  async next(c) {
    const yes = c.answers.review === "yes";
    delete c.answers.review;
    if (!yes) { c.answers.end = c.t.notChanged; return inListing ? "preview" : null; }
    const to = await outcome(c, await publish(c, true));
    if (inListing || to === null) return to;
    c.answers.end = c.note; c.note = undefined;                 // something else is in the way now, e.g. a photo still being checked
    return null;
  },
});
const review = reviewStep(true);

// ---------------------------------------------------------------- starting
const unfinished = (c: StepCtx) => c.sql`select l.id, l.ref, l.title, pt.name as type_name, loc.name as locality from listings l join listing_statuses s on s.id = l.status_id
  join chat_drafts d on d.listing_id = l.id left join property_types pt on pt.id = l.type_id left join listing_locations lo on lo.listing_id = l.id left join localities loc on loc.id = lo.locality_id
  where l.user_id = ${c.contact.userId} and s.code = 'draft' order by l.updated_at desc limit 1`;
async function newDraft(c: StepCtx) {
  const meta = await metaOf(c), code = { sell: "sale", rent_out: "rent" }[c.answers.intent as string];
  const [l] = await c.sql`insert into listings (user_id, status_id) values (${c.contact.userId}, ${idOf(meta.statuses, "draft")}) returning id`;
  c.answers.id = l.id;
  await c.sql`insert into chat_drafts (listing_id) values (${l.id})`;
  await put(c, (i) => { if (code) i.basic.purposeId = idOf(meta.purposes, code); });
  c.note = c.note ? `${c.note}\n\n${c.t.tip}` : c.t.tip;   // after sign-up the "account made" note comes first (CAC-001)
}
const resume: Step = {
  async ask(c) { const [l] = await unfinished(c); c.answers.old = l.id; return buttons(c.t.askResume([l.ref, l.typeName, l.locality].filter(Boolean).join(", ")), ["go", c.t.carryOn], ["new", c.t.startNew]); },
  read: (i, c) => pick(i, [{ id: "go", title: c.t.carryOn }, { id: "new", title: c.t.startNew }]),
  async next(c) {
    const old = c.answers.old; delete c.answers.old;
    if (c.answers.resume === "go") c.answers.id = old; else await newDraft(c);
    delete c.answers.resume;
    return nextStep(c);
  },
};
/** Only a chat linked to an account can change listings (AUTH-004: every account can). Checked on every message. */
async function hasAccount(c: StepCtx): Promise<Reply | null> {
  return (await accountOf(c)) ? null : text(c.t.noAccount(c.webBaseUrl));
}
const DETAILS: DetailKey[] = ["builtUpArea", "carpetArea", "superBuiltUpArea", "plotArea", "bedrooms", "bathrooms", "balconies", "floorNo", "totalFloors", "ageYears",
  "facingId", "coveredParking", "openParking", "furnishingId", "constructionStatusId", "possessionDate", "availableFrom"];
export const listing: Flow = {
  async first(c) {
    if (c.answers.id) return nextStep(c);
    if ((await unfinished(c)).length) return "resume";
    await newDraft(c);
    return nextStep(c);
  },
  async guard(c) {
    const no = await hasAccount(c);
    if (no || !c.answers.id) return no;
    // Published, sent to review or deleted on the web in the meantime
    const [l] = await c.sql`select s.code from listings l join listing_statuses s on s.id = l.status_id where l.id = ${c.answers.id} and l.user_id = ${c.contact.userId}`;
    return l && (l.code === "draft" || l.code === "changes_needed") ? null : text(c.t.notDraft);
  },
  steps: { resume, purpose, category, type, pin, city, locality, address, pincode, ...Object.fromEntries(DETAILS.map((k) => [k, detail(k)])),
    salePrice: money((c) => c.t.askPrice, 10_000, (i, v) => { i.pricing.salePrice = v; }), monthlyRent: money((c) => c.t.askRent, 500, (i, v) => { i.pricing.monthlyRent = v; }),
    securityDeposit: deposit, leasePeriod, maintenance, negotiable, charges, amenities, photos, ownerName, ownerMobile, ownerOk, preview, review },
  async undo(c, step) {
    if (step === "photos") { delete c.answers.photosDone; return; }              // photos already sent stay
    if (step === "city") delete c.answers.cityId;
    if (step === "pin") delete c.answers.pinTried;
    await c.sql`update chat_drafts set skipped = array_remove(skipped, ${step}) where listing_id = ${c.answers.id}`;
    await put(c, (i) => {
      const { basic: b, location: l, pricing: p, owner: o, details: d } = i;
      const clear: Record<string, () => void> = {
        purpose: () => { delete b.purposeId; delete b.categoryId; delete b.typeId; }, category: () => { delete b.categoryId; delete b.typeId; }, type: () => { delete b.typeId; },
        pin: () => { delete l.lat; delete l.lng; delete l.localityId; delete l.pin; }, city: () => { delete l.localityId; }, locality: () => { delete l.localityId; },
        address: () => { delete l.address; }, pincode: () => { delete l.pin; }, salePrice: () => { delete p.salePrice; }, monthlyRent: () => { delete p.monthlyRent; },
        securityDeposit: () => { delete p.securityDeposit; }, leasePeriod: () => { delete p.leasePeriodMonths; }, maintenance: () => { delete p.maintenanceMonthly; delete p.maintenanceIncluded; },
        negotiable: () => { delete p.negotiable; }, charges: () => { p.charges = []; }, amenities: () => { i.amenityIds = []; },
        ownerName: () => { delete o.ownerName; }, ownerMobile: () => { delete o.ownerMobile; delete o.ownerAuthorised; },
      };
      if (clear[step]) clear[step](); else delete d[step as DetailKey];
    });
  },
  finish: (c) => text(c.answers.end),
};

// ---------------------------------------------------------------- changing a listing in plain words (CLS-009)
function change(i: ListingInput, ch: Change) {
  if (ch.kind === "price") i.pricing.salePrice = ch.value;
  else if (ch.kind === "rent") i.pricing.monthlyRent = ch.value;
  else if (ch.kind === "deposit") i.pricing.securityDeposit = ch.value;
  else if (ch.kind === "maintenance") { i.pricing.maintenanceMonthly = ch.value; delete i.pricing.maintenanceIncluded; }
  else if (ch.kind === "available") i.details.availableFrom = ch.date;
}
const FOR: Record<string, ("sale" | "rent" | "lease")[]> = { price: ["sale"], sold: ["sale"], rent: ["rent", "lease"], deposit: ["rent", "lease"], rented: ["rent", "lease"], available: ["rent", "lease"] };
const purposesFor = (ch: Change) => FOR[ch.kind === "status" ? ch.status : ch.kind] ?? ["sale", "rent", "lease"];
const notFor = (c: StepCtx, p: Draft["purpose"], ch: Change) => (p && purposesFor(ch).includes(p) ? null : new Again(p === "sale" ? c.t.onlyRent : c.t.onlySale));
const statusesFor = (ch: Change) => (ch.kind !== "status" ? ["active", "inactive"] : { active: ["inactive", "sold", "rented"], inactive: ["active"], sold: ["active", "inactive"], rented: ["active", "inactive"] }[ch.status]);
const editable = (c: StepCtx, ch: Change) => c.sql`select l.id, l.ref, l.title from listings l join listing_statuses s on s.id = l.status_id join listing_purposes p on p.id = l.purpose_id
  where l.user_id = ${c.contact.userId} and s.code = any(${statusesFor(ch)}::text[]) and p.code = any(${purposesFor(ch)}::text[]) order by l.updated_at desc limit 10`;
const immediate = (ch: Change) => ch.kind === "status" && (ch.status === "sold" || ch.status === "rented");

/** Makes the change. Returns "review" when the person has to agree to a check by the team first, else null with `answers.end` set. */
async function applyStep(c: StepCtx): Promise<string | null> {
  const ch = c.answers.change as Change;
  if (ch.kind !== "status" || ch.status !== "active") { c.answers.end = await apply(c); return null; }
  const d = await draft(c), r = await changeStatus(c.sql, d.meta, d.id, d.account, "active", false);
  if (r.kind === "needs_review") return toReview(c, r);
  c.answers.end = r.kind === "changed" ? c.t.statusNow(await refOf(c), c.t.status.active) : r.kind === "checking" ? c.t.checking
    : c.t.notSaved(r.kind === "refused" ? r.error : r.kind === "errors" ? r.errors[0].message : "");
  return null;
}
async function apply(c: StepCtx): Promise<string> {
  const ch = c.answers.change as Change, d = await draft(c), ref = await refOf(c);
  if (ch.kind === "status") {
    const r = await changeStatus(c.sql, d.meta, d.id, d.account, ch.status, false);
    return r.kind === "changed" ? c.t.statusNow(ref, c.t.status[r.status] ?? r.status) : c.t.notSaved(r.kind === "refused" ? r.error : "");
  }
  const bad = await put(c, (i) => change(i, ch));
  if (bad) return bad.text;
  if (d.status === "active") {
    // MNG-004: a live listing must stay complete
    const errors = await checkPublish(c.sql, d.meta, d.id, await load(c.sql, d.meta, d.id), d.account.role);
    if (errors.length) { await put(c, (i) => Object.assign(i, d.input)); return c.t.notSaved(errors[0].message); }
  }
  return c.t.savedLive(ref);
}
const show = (c: StepCtx, ch: Change) => (ch.kind === "status" ? c.t.status[ch.status] : ch.kind === "available" ? `${c.t.sum.from}: ${ch.date}`
  : `${{ price: c.t.sum.price, rent: c.t.sum.rent, deposit: c.t.sum.deposit, maintenance: c.t.sum.maintenance }[ch.kind]}: ${formatINR(ch.value)}`);
export const edit: Flow = {
  guard: hasAccount,
  first: (c) => (c.answers.id ? "confirm" : "which"),
  steps: {
    which: {
      async ask(c) { return list(c.t.whichListing, c.t.menuButton, (await editable(c, c.answers.change)).map((l) => ({ id: String(l.id), title: l.ref, description: short(l.title ?? "", 72) || undefined }))); },
      async read(i, c) { return pick(i, (await editable(c, c.answers.change)).map((l) => ({ id: String(l.id), title: l.ref }))); },
      async next(c) {
        c.answers.id = Number(c.answers.which);
        return immediate(c.answers.change) ? applyStep(c) : "confirm";
      },
    },
    confirm: {
      async ask(c) { return { type: "buttons", text: c.t.askChange(await refOf(c), show(c, c.answers.change)), buttons: yesNo(c) }; },
      read: (i, c) => { const id = pick(i, yesNo(c)); return id && (id === "yes" ? "yes" : "no"); },
      async next(c) { if (c.answers.confirm === "yes") return applyStep(c); c.answers.end = c.t.notChanged; return null; },
    },
    review: reviewStep(false),
  },
  finish: (c) => text(c.answers.end),
};
/** Starts a change when the message is one and this person has a listing it fits. Null: not a change. */
export async function plainChange(flows: Flows, c: StepCtx, input: Input): Promise<Turn | null> {
  const ch = input.type === "text" && c.contact.userId ? readChange(input.text, c.now) : undefined;
  if (!ch) return null;
  const all = await editable(c, ch);
  if (!all.length) return { replies: [text(c.t.nothingToChange)], session: null };
  if (all.length === 1 && immediate(ch) && !(await hasAccount(c))) { c.answers = { change: ch, id: all[0].id }; return { replies: [text(await apply(c))], session: null }; }
  return begin(flows, "edit", c, { change: ch, ...(all.length === 1 ? { id: all[0].id } : {}) });
}

// ---------------------------------------------------------------- my listings (CLS-010)
const mineRows = (c: StepCtx) => c.sql`select l.id, l.ref, l.title, s.code from listings l join listing_statuses s on s.id = l.status_id where l.user_id = ${c.contact.userId} order by l.updated_at desc limit 10`;
export const mine: Flow = {
  async guard(c) { return (await hasAccount(c)) ?? ((await mineRows(c)).length ? null : text(c.t.noListings)); },
  first: "which",
  steps: { which: {
    async ask(c) { return list(c.t.yourListings, c.t.menuButton, (await mineRows(c)).map((l) => ({ id: String(l.id), title: l.ref, description: short(`${c.t.status[l.code] ?? l.code}: ${l.title ?? "-"}`, 72) }))); },
    async read(i, c) { return pick(i, (await mineRows(c)).map((l) => ({ id: String(l.id), title: l.ref }))); },
    next: () => null,
  } },
  async finish(c) {
    c.answers.id = Number(c.answers.which);
    const d = await draft(c);
    if (d.status === "draft" || d.status === "changes_needed") return { go: "listing", answers: { id: d.id, ...(d.status === "changes_needed" ? { photosDone: true } : {}) } };
    return text(`${await refOf(c)}: ${c.t.status[d.status!]}\n\n${await summary(c, d.id, d.meta, d.input)}\n\n${d.status === "in_review" ? c.t.waitingReview : c.t.changeHow}`);
  },
};
