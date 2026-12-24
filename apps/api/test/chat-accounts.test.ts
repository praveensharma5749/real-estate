import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { T } from "../src/bot/text.js";
import { HOUR, MIN, NOON, setupBot, tap, textOf } from "./bot-helpers.js";
import { cookieOf, jpeg, register, upload } from "./helpers.js";

const b = await setupBot({ sms: true });
beforeEach(() => b.clean());
afterAll(() => b.close());

type Who = Parameters<typeof b.say>[1];
const last = async (m: Parameters<typeof b.say>[0], who?: Who) => { const r = await b.say(m, who); return textOf(r.at(-1)); };
const codeFrom = () => /^\d{6}/.exec(b.texts.at(-1)!.text)![0];
/** Up to the question about the number. */
async function toNumber(intent = "sell", who?: Who) { await b.say("hi", who); await b.say(tap(intent), who); await b.say(tap("yes"), who); return last(tap("yes"), who); }
async function toCode(who?: Who) { await toNumber("sell", who); return last(tap("yes"), who); }
async function owner(who?: Who) { await toCode(who); await b.say(codeFrom(), who); return last("Priya Sharma", who); }
const users = () => b.sql`select u.*, r.code as role from users u join roles r on r.id = u.role_id order by u.id`;
const post = (url: string, payload: object, cookie = "") => b.app.inject({ method: "POST", url: `/api/v1${url}`, payload, headers: cookie ? { cookie } : {} });
const linkIn = (text: string) => /token=([\w-]+)/.exec(text)![1];
async function admin() { return cookieOf(await post("/admin/auth/login", { username: "admin", password: "12345678" })); }

describe("CAC-001 sign up in chat", () => {
  it("CAC-001 an owner confirms the number, gives a name, and has a waiting Seller account linked to the chat", async () => {
    expect(await toNumber()).toBe(T.en.askNumber("5678"));
    expect(await last(tap("yes"))).toBe(`${T.en.codeSent("5678")}\n\n${T.en.askCode}`);
    expect(b.texts).toHaveLength(1); expect(b.texts[0].mobile).toBe("9812345678");
    expect(await last(codeFrom())).toBe(`${T.en.numberOk}\n\n${T.en.askName}`);
    expect(await last(" Priya   Sharma ")).toBe(T.en.accountWaiting);
    const [u] = await users();
    expect(u).toMatchObject({ role: "seller", fullName: "Priya Sharma", mobile: "9812345678", email: null, passwordHash: null, approvalStatus: "pending" });
    expect(u.mobileVerifiedAt).not.toBeNull();
    expect((await b.sql`select user_id from wa_contacts`)[0].userId).toBe(u.id);
    expect((await b.sql`select purpose from user_consents order by id`).map((r) => r.purpose)).toEqual(["chat_privacy", "age_18_plus"]);
  });
  it("CAC-001 a broker also gives business details, with the web form's rules", async () => {
    await toNumber("lister"); await b.say(tap("yes"));
    expect(await last(codeFrom())).toContain(T.en.askRole);
    expect(await last(tap("broker"))).toBe(T.en.askName);
    await b.say("Ravi Mehta");
    expect(await last("X")).toContain(T.en.length(2, 120));
    await b.say("Mehta Homes"); await b.say("12 MI Road");
    expect(await last("Atlantis")).toContain("Jaipur");
    expect(await last("jaipur")).toBe(T.en.askBusinessPhone);
    expect(await last(tap("same"))).toBe(T.en.accountWaiting);
    expect((await users())[0].role).toBe("broker");
    expect((await b.sql`select p.agency_name, p.business_address, c.name as city, p.business_phone from broker_profiles p join cities c on c.id = p.city_id`)[0])
      .toEqual({ agencyName: "Mehta Homes", businessAddress: "12 MI Road", city: "Jaipur", businessPhone: "9812345678" });
  });
  it("CAC-001 a builder is told accounts are not open; nothing is created", async () => {
    await toNumber("lister"); await b.say(tap("yes")); await b.say(codeFrom());
    expect(await last(tap("builder"))).toBe(T.en.builderLater);
    expect(await users()).toHaveLength(0);
  });
  it("CAC-001 another number can be used; a foreign or hidden number is asked for", async () => {
    await toNumber();
    expect(await last(tap("other"))).toBe(T.en.askMobile);
    expect(await last("12345")).toContain(T.en.badMobile);
    await b.say("+91 98111 22233");
    expect(b.texts[0].mobile).toBe("9811122233");
    expect(await toNumber("sell", { phone: "14155550100" })).toBe(T.en.askMobile);
    expect(await toNumber("sell", { phone: null, id: "US.7" })).toBe(T.en.askMobile);
  });
});

describe("CAC-002 code by SMS", () => {
  it("CAC-002 wrong codes count down and kill the code; Hindi digits work; the code is stored only as a hash", async () => {
    await toCode();
    const good = codeFrom(), bad = good === "000000" ? "000001" : "000000";
    expect(await last("12")).toContain(T.en.codeShape);
    for (const left of [4, 3, 2, 1]) expect(await last(bad)).toContain(T.en.codeWrong(left));
    expect(await last(bad)).toContain(T.en.codeDead);
    expect(await last(good)).toContain(T.en.codeDead);
    expect(await last(tap("resend"))).toContain(T.en.codeSent("5678"));
    const second = codeFrom(), hindi = second.replace(/\d/g, (d) => String.fromCharCode(0x966 + Number(d)));
    expect(await last(hindi)).toContain(T.en.askName);
    const all = JSON.stringify([await b.sql`select * from chat_codes`, await b.sql`select body from wa_messages where direction = 'in'`, await b.sql`select payload from wa_events`, await b.sql`select * from wa_conversations`]);
    for (const secret of [good, second, hindi]) expect(all).not.toContain(secret);
  });
  it("CAC-002 a code works for 10 minutes, and only the newest one works", async () => {
    await toCode(); const first = codeFrom();
    await b.say(tap("resend")); const second = codeFrom();
    if (first !== second) expect(await last(first)).toContain("not right");
    b.jump(new Date(NOON.getTime() + 11 * MIN));
    expect(await last(second)).toContain(T.en.codeDead);
  });
  it("CAC-002 limits: 3 an hour for a chat; 3 an hour and 6 a day for a number, whoever asks", async () => {
    await toCode(); await b.say(tap("resend")); await b.say(tap("resend"));
    expect(await last(tap("resend"))).toContain(T.en.codeLimit);
    expect(b.texts).toHaveLength(3);
    const other = { phone: "919800000077" };
    await toNumber("sell", other); await b.say(tap("other"), other);
    expect(await last("9812345678", other)).toContain(T.en.codeLimit);
    b.jump(new Date(NOON.getTime() + HOUR + MIN));
    for (let i = 0; i < 3; i++) await b.say(tap("resend"));
    expect(b.texts).toHaveLength(6);
    b.jump(new Date(NOON.getTime() + 3 * HOUR));
    expect(await last(tap("resend"))).toContain(T.en.codeLimit);
    expect(b.texts).toHaveLength(6);
  });
  it("CAC-002 when the SMS cannot be sent, it says so and does not use up a try", async () => {
    b.smsNet.fail = true;
    expect(await toCode()).toContain(T.en.codeNotSent);
    b.smsNet.fail = false;
    expect(await last(tap("resend"))).toContain(T.en.codeSent("5678"));
  });
  it("CAC-003 with no SMS service the person gets the web address", async () => {
    const x = await setupBot();
    await x.say("hi"); await x.say(tap("sell")); await x.say(tap("yes"));
    expect(textOf((await x.say(tap("no")))[0])).toBe(T.en.listOnWeb("https://re.test"));
    await x.close();
  });
});

describe("CAC-004 the number already has an account", () => {
  it("CAC-004 a web account is linked only after its owner signs in and confirms", async () => {
    const mine = await register(b.app, { mobile: "9812345678" }, { pending: true }), other = await register(b.app, {}, { pending: true });
    await toCode();
    const text = await last(codeFrom());
    expect(text).toContain("https://re.test/link-chat?token=");
    const token = linkIn(text), linked = async () => (await b.sql`select user_id from wa_contacts`)[0].userId;
    expect(await linked()).toBeNull();
    const see = (cookie: string) => b.app.inject({ method: "GET", url: `/api/v1/me/link-chat?token=${token}`, headers: { cookie } });
    expect((await see("")).statusCode).toBe(401);
    expect((await see(other.cookie)).statusCode).toBe(403);
    expect((await post("/me/link-chat", { token }, other.cookie)).statusCode).toBe(400);
    expect((await see(mine.cookie)).json()).toEqual({ name: "Priya Sharma", numberEnd: "5678" });
    expect(await linked()).toBeNull();                       // looking is not confirming
    expect((await post("/me/link-chat", { token }, mine.cookie)).statusCode).toBe(200);
    expect(await linked()).toBe(mine.id);
    expect((await post("/me/link-chat", { token }, mine.cookie)).statusCode).toBe(400);
    expect((await post("/auth/link/redeem", { token })).statusCode).toBe(400);      // a connect link never signs anyone in
  });
  it("CAC-004 a number used by a chat account of another WhatsApp user is not handed over", async () => {
    await owner();
    const newOwner = { id: "IN.someone-else" };              // the number was passed on
    await toCode(newOwner);
    expect(await last(codeFrom(), newOwner)).toBe(T.en.numberElsewhere);
    expect(await b.sql`select id from wa_contacts where user_id is not null`).toHaveLength(1);
  });
});

describe("CAC-005 login from chat", () => {
  it("CAC-005 the link signs in once, only when the button is pressed, for 10 minutes", async () => {
    await owner();
    const token = linkIn(await last("login"));
    const r = await post("/auth/link/redeem", { token });
    expect(r.statusCode).toBe(200); expect(r.json().user).toMatchObject({ fullName: "Priya Sharma", email: null });
    expect((await b.app.inject({ method: "GET", url: "/api/v1/auth/session", headers: { cookie: cookieOf(r) } })).json().user.mobile).toBe("9812345678");
    expect((await post("/auth/link/redeem", { token })).statusCode).toBe(400);
    const late = linkIn(await last("login"));
    await b.sql`update chat_links set expires_at = now() - interval '1 second'`;
    expect((await post("/auth/link/redeem", { token: late })).json().error).toMatch(/expired/);
  });
  it("CAC-005 with no linked account it explains how to get one", async () => {
    expect(await last("login")).toBe(T.en.noAccount("https://re.test"));
  });
  it("CAC-005 an account without a password cannot be entered or changed with any password", async () => {
    await owner();
    const cookie = cookieOf(await post("/auth/link/redeem", { token: linkIn(await last("login")) }));
    expect((await post("/auth/login", { identifier: "9812345678", password: "anything1" })).statusCode).toBe(401);
    expect((await post("/me/delete", { currentPassword: "x", confirm: "DELETE" }, cookie)).statusCode).toBe(400);
    expect((await post("/me/password", { currentPassword: "x", password: "secret123", confirmPassword: "secret123" }, cookie)).statusCode).toBe(400);
  });
});

describe("CAC-006 approval and leaving", () => {
  const decide = async (what: "approve" | "reject", body = {}) => post(`/admin/accounts/${(await users())[0].id}/${what}`, body, await admin());
  it("CAC-006 nothing can be listed while waiting; the decision arrives on WhatsApp", async () => {
    await owner(); await b.say("menu");
    expect(await last(tap("sell"))).toBe(T.en.stillWaiting);
    expect((await decide("approve")).statusCode).toBe(200);
    await b.bot.minute(); await b.run();
    expect(textOf(b.sent.at(-1)!.message)).toBe("Good news, Priya Sharma: your account is approved. Reply here to list your property.");
  });
  it("CAC-006 a rejection arrives with its reason, and the menu repeats it", async () => {
    await owner();
    expect((await decide("reject", { reason: "Name does not match" })).statusCode).toBe(200);
    await b.bot.minute(); await b.run();
    expect(textOf(b.sent.at(-1)!.message)).toContain("Reason: Name does not match.");
    await b.say("menu");
    expect(await last(tap("rent_out"))).toBe(T.en.notApproved("Name does not match"));
  });
  it("CAC-006 a web account with no chat is approved as before", async () => {
    await register(b.app, {}, { pending: true });
    expect((await decide("approve")).statusCode).toBe(200);
    expect(await b.sql`select 1 from wa_notifications`).toHaveLength(0);
  });
  it("CAC-006 delete me removes a chat account with its listings and files; a web account stays", async () => {
    await owner(); await b.sql`update users set approval_status = 'approved'`;
    const cookie = cookieOf(await post("/auth/link/redeem", { token: linkIn(await last("login")) }));
    const l = (await post("/listings", {}, cookie)).json();
    await upload(b.app, cookie, l.id, await jpeg());
    const files = () => b.sql`select count(*)::int as n from listing_images`;
    expect((await files())[0].n).toBe(1);
    expect(await last("delete me")).toBe(T.en.deleteAskAll(1));
    expect(await last(tap("yes"))).toBe(T.en.deletedAll);
    expect(await users()).toHaveLength(0); expect((await files())[0].n).toBe(0);
    expect(await b.sql`select 1 from wa_contacts`).toHaveLength(0);

    const web = await register(b.app, { mobile: "9812345678" }, { pending: true });
    await toCode(); await post("/me/link-chat", { token: linkIn(await last(codeFrom())) }, web.cookie);
    expect(await last("delete me")).toBe(T.en.deleteAsk);
    await b.say(tap("yes"));
    expect(await users()).toHaveLength(1);
    expect(await b.sql`select 1 from wa_contacts`).toHaveLength(0);
  });
});
