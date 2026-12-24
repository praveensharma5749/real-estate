import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Meta } from "../src/meta.js";
import { byCode, clean, cookieOf, flatForSale, register, setup, upload, meta as getMeta, type Ctx } from "./helpers.js";

// CHG-013: optional property questions on the Property details step (LST-025..028)
let c: Ctx;
let m: Meta;
c = await setup();
beforeAll(async () => { m = await getMeta(c.app); });
beforeEach(async () => { await clean(c.sql); });
afterAll(async () => { await c.app.close(); await c.sql.end(); });

const req = (method: "GET" | "POST" | "PUT", url: string, cookie: string, payload?: unknown) =>
  c.app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload: payload as object });
const create = async (cookie: string, body: unknown) => {
  const r = await req("POST", "/listings", cookie, body);
  if (r.statusCode !== 201) throw new Error(`create ${r.statusCode} ${r.body}`);
  return r.json().id as number;
};
const questions = () => m.questionSections.flatMap((s) => s.questions);
const q = (code: string) => byCode(questions(), code);
const opt = (question: string, code: string) => byCode(q(question).options, code).id;
const answer = (question: string, ...codes: string[]) => ({ questionId: q(question).id, optionIds: codes.map((x) => opt(question, x)) });
const stored = async (id: number) => (await c.sql`select count(*)::int as n from listing_question_answers where listing_id = ${id}`)[0].n as number;

describe("property questions master data", () => {
  it("LST-026 six groups in order with 49 questions, residential only", () => {
    expect(m.questionSections.map((s) => s.name)).toEqual([
      "Colony and building", "Security", "How far is the nearest…", "Surroundings", "Inside the home", "Parking and access"]);
    expect(m.questionSections.map((s) => s.questions.length)).toEqual([7, 6, 16, 8, 8, 4]);
    const residential = byCode(m.categories, "residential").id;
    expect(questions().every((x) => x.categoryIds.length === 1 && x.categoryIds[0] === residential)).toBe(true);
    expect(q("gated_colony").text).toBe("Is the home inside a gated (closed) colony?");
    expect(q("near_hospital").options.map((o) => o.label)).toEqual(["Under 500 m", "500 m–1 km", "1–3 km", "3–5 km", "Over 5 km"]);
  });

  it("LST-026 CCTV and drinking water take several answers; CCTV's None stands alone", () => {
    expect(questions().filter((x) => x.multiple).map((x) => x.code)).toEqual(["cctv", "drinking_water"]);
    expect(q("cctv").options.filter((o) => o.isNone).map((o) => o.label)).toEqual(["None"]);
  });
});

describe("property questions on a listing", () => {
  it("LST-025 answers are saved with the draft and come back unchanged", async () => {
    const { cookie } = await register(c.app);
    const answers = [answer("gated_colony", "yes"), answer("cctv", "gate", "parking"), answer("near_school", "500m_1km")];
    const id = await create(cookie, { ...(await flatForSale(m, c.sql)), answers });
    const l = (await req("GET", `/listings/${id}`, cookie)).json();
    expect(l.data.answers).toEqual(answers);
  });

  it("LST-025 an answer can be changed or cleared", async () => {
    const { cookie } = await register(c.app);
    const body = await flatForSale(m, c.sql);
    const id = await create(cookie, { ...body, answers: [answer("gated_colony", "yes"), answer("corner", "no")] });
    await req("PUT", `/listings/${id}`, cookie, { ...body, answers: [answer("gated_colony", "no")] });
    expect((await req("GET", `/listings/${id}`, cookie)).json().data.answers).toEqual([answer("gated_colony", "no")]);
  });

  it("LST-025 LST-013 a listing publishes with no answers, and with some answers", async () => {
    const { cookie } = await register(c.app);
    for (const [i, answers] of [[], [answer("lift", "backup")]].entries()) {
      const id = await create(cookie, { ...(await flatForSale(m, c.sql, { address: `C-${i}, Amrapali Marg` })), answers });
      for (let k = 0; k < 3; k++) await upload(c.app, cookie, id);
      const p = await req("POST", `/listings/${id}/publish`, cookie);
      expect(p.statusCode).toBe(200);
      expect(p.json().status).toBe("active");
    }
  });

  it("LST-027 LST-015 an option from another question, an unknown question and two answers to a single-choice question are refused", async () => {
    const { cookie } = await register(c.app);
    const body = await flatForSale(m, c.sql);
    const cases = [
      { questionId: q("gated_colony").id, optionIds: [opt("corner", "yes")] },
      { questionId: 32000, optionIds: [opt("corner", "yes")] },
      { questionId: q("gated_colony").id, optionIds: [opt("gated_colony", "yes"), opt("gated_colony", "no")] },
    ];
    for (const a of cases) {
      const r = await req("POST", "/listings", cookie, { ...body, answers: [answer("corner", "yes"), a] });
      expect(r.statusCode).toBe(400);
      expect(r.json().errors.map((e: any) => e.field)).toContain("answers.1");
    }
    expect((await c.sql`select count(*)::int as n from listings`)[0].n).toBe(0);
  });

  it("LST-027 None cannot be combined with other CCTV answers", async () => {
    const { cookie } = await register(c.app);
    const r = await req("POST", "/listings", cookie, { ...(await flatForSale(m, c.sql)), answers: [answer("cctv", "gate", "none")] });
    expect(r.statusCode).toBe(400);
    expect(r.json().errors).toContainEqual(expect.objectContaining({ field: "answers.0", message: "None cannot be combined with other answers" }));
  });

  it("LST-027 LST-005 answers are not stored for a plot, and are dropped when the type changes to a plot", async () => {
    const { cookie } = await register(c.app);
    const plot = byCode(m.types, "residential_plot").id;
    const id = await create(cookie, { basic: { typeId: plot }, answers: [answer("corner", "yes")] });
    expect(await stored(id)).toBe(0);
    const flat = await create(cookie, { ...(await flatForSale(m, c.sql)), answers: [answer("corner", "yes")] });
    expect(await stored(flat)).toBe(1);
    await req("PUT", `/listings/${flat}`, cookie, { basic: { typeId: plot }, answers: [answer("corner", "yes")] });
    expect(await stored(flat)).toBe(0);
  });

  it("LST-028 the admin sees the answers on the listing", async () => {
    const { cookie } = await register(c.app);
    const id = await create(cookie, { ...(await flatForSale(m, c.sql)), answers: [answer("road_floods", "never")] });
    const login = await c.app.inject({ method: "POST", url: "/api/v1/admin/auth/login", payload: { username: "admin", password: "12345678" } });
    const l = (await req("GET", `/admin/listings/${id}`, cookieOf(login))).json();
    expect(l.data.answers).toEqual([answer("road_floods", "never")]);
  });
});
