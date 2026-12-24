import { randomBytes, randomInt } from "node:crypto";
import { sha256 } from "../auth.js";
import { Again, buttons, pick, plain, text, type Flow, type Step, type StepCtx } from "./engine.js";
import { digits, readMobile } from "./parse.js";
import { NOTICE_VERSION } from "./text.js";

const MIN = 60_000, HOUR = 60 * MIN;
const CODE_MIN = 10, TRIES = 5, PER_HOUR = 3, PER_DAY = 6;      // CAC-002
const CONNECT_MIN = 15, LOGIN_MIN = 10;                          // CAC-004, CAC-005

/** The person's own WhatsApp number when it is an Indian mobile. */
const ownMobile = (c: StepCtx) => (c.contact.phone?.startsWith("91") ? readMobile(c.contact.phone) : undefined);

export async function chatLink(c: StepCtx, kind: "login" | "connect", userId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await c.sql`insert into chat_links (token_hash, kind, contact_id, user_id, expires_at)
    values (${sha256(token)}, ${kind}, ${c.contactId}, ${userId}, ${new Date(c.now.getTime() + (kind === "login" ? LOGIN_MIN : CONNECT_MIN) * MIN)})`;
  return `${c.webBaseUrl}/${kind === "login" ? "chat-login" : "link-chat"}?token=${token}`;
}

/** Sends a new code. Sets what to say next in `c.note`; returns the step to go to. */
async function sendCode(c: StepCtx): Promise<string> {
  const mobile = c.answers.phone as string, ago = (ms: number) => new Date(c.now.getTime() - ms);
  await c.sql`select pg_advisory_xact_lock(7, hashtext(${mobile}))`;       // two chats asking for one number at the same moment
  const [n] = await c.sql`select count(*) filter (where contact_id = ${c.contactId} and created_at > ${ago(HOUR)})::int as chat,
      count(*) filter (where mobile = ${mobile} and created_at > ${ago(HOUR)})::int as hour, count(*) filter (where mobile = ${mobile})::int as day
    from chat_codes where (contact_id = ${c.contactId} or mobile = ${mobile}) and created_at > ${ago(24 * HOUR)}`;
  if (n.chat >= PER_HOUR || n.hour >= PER_HOUR || n.day >= PER_DAY) { c.note = c.t.codeLimit; return "code"; }
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  try { await c.svc.sms!.send(mobile, `${code} is your Real Estate IQ code. It works for ${CODE_MIN} minutes. Do not share it.`); }
  catch (err) {
    c.svc.log.error({ err }, "SMS code not sent");
    c.note = c.t.codeNotSent;
    return "code";
  }
  await c.sql`update chat_codes set used_at = ${c.now} where contact_id = ${c.contactId} and used_at is null`;       // only the newest works
  await c.sql`insert into chat_codes (contact_id, mobile, code_hash, expires_at, created_at)
    values (${c.contactId}, ${mobile}, ${sha256(`${c.contactId}:${code}`)}, ${new Date(c.now.getTime() + CODE_MIN * MIN)}, ${c.now})`;
  c.note = c.t.codeSent(mobile.slice(-4));
  return "code";
}

const number: Step = {
  ask: (c) => buttons(c.t.askNumber(ownMobile(c)!.slice(-4)), ["yes", c.t.numberYes], ["other", c.t.numberOther]),
  read: (i, c) => pick(i, [{ id: "yes", title: c.t.numberYes }, { id: "other", title: c.t.numberOther }]),
  async next(c) {
    if (c.answers.number === "other") return "mobile";
    c.answers.phone = ownMobile(c);
    return sendCode(c);
  },
};
const mobile: Step = {
  ask: (c) => text(c.t.askMobile),
  read: (i, c) => (i.type === "text" ? readMobile(i.text) ?? new Again(c.t.badMobile) : undefined),
  next: (c) => { c.answers.phone = c.answers.mobile; return sendCode(c); },
};
const code: Step = {
  secret: true,
  ask: (c) => buttons(c.t.askCode, ["resend", c.t.codeAgain], ["change", c.t.numberOther]),
  async read(i, c) {
    const choice = pick(i, [{ id: "resend", title: c.t.codeAgain }, { id: "change", title: c.t.numberOther }].filter((o) => i.type === "choice" || plain(o.title) === plain(i.type === "text" ? i.text : "")));
    if (choice) return choice;
    const typed = i.type === "text" ? digits(i.text).replace(/[\s-]/g, "") : "";
    if (!/^\d{6}$/.test(typed)) return new Again(c.t.codeShape);
    const [row] = await c.sql`select id, code_hash, attempts, expires_at from chat_codes
      where contact_id = ${c.contactId} and used_at is null order by id desc limit 1 for update`;
    if (!row || row.expiresAt <= c.now || row.attempts >= TRIES) return new Again(c.t.codeDead);
    if (row.codeHash !== sha256(`${c.contactId}:${typed}`)) {
      await c.sql`update chat_codes set attempts = attempts + 1 where id = ${row.id}`;
      const left = TRIES - row.attempts - 1;
      return new Again(left ? c.t.codeWrong(left) : c.t.codeDead);
    }
    await c.sql`update chat_codes set used_at = ${c.now} where id = ${row.id}`;
    return "ok";
  },
  async next(c) {
    if (c.answers.code === "resend") return sendCode(c);
    if (c.answers.code === "change") return "mobile";
    c.answers.verified = true;
    const [u] = await c.sql`select id, password_hash is not null as web from users where mobile = ${c.answers.phone}`;
    if (u) {
      // CAC-004: never linked on the strength of the number alone
      c.answers.end = u.web ? c.t.confirmOnWeb(await chatLink(c, "connect", u.id)) : c.t.numberElsewhere;
      return null;
    }
    c.note = c.t.numberOk;
    return c.answers.intent === "lister" ? "role" : "name";
  },
};
const role: Step = {
  ask: (c) => buttons(c.t.askRole, ["broker", c.t.broker], ["builder", c.t.builder]),
  read: (i, c) => pick(i, [{ id: "broker", title: c.t.broker }, { id: "builder", title: c.t.builder }]),
  next(c) {
    if (c.answers.role === "broker") return "name";
    c.answers.end = c.t.builderLater;
    return null;
  },
};
/** A short text answer within the same limits as the web form. */
const words = (ask: (c: StepCtx) => string, min: number, max: number, next: Step["next"]): Step => ({
  ask: (c) => text(ask(c)),
  read(i, c) {
    if (i.type !== "text") return undefined;
    const v = i.text.trim().replace(/\s+/g, " ");
    return v.length >= min && v.length <= max ? v : new Again(c.t.length(min, max));
  },
  next,
});
const city: Step = {
  ask: (c) => text(c.t.askBusinessCity),
  async read(i, c) {
    if (i.type !== "text") return undefined;
    const all = await c.sql`select id, name from cities where is_active order by name`;
    return all.find((x) => plain(x.name) === plain(i.text))?.id ?? new Again(c.t.cityUnknown(all.map((x) => x.name).join(", ")));
  },
  next: () => "businessPhone",
};
const businessPhone: Step = {
  ask: (c) => buttons(c.t.askBusinessPhone, ["same", c.t.sameNumber]),
  read: (i, c) => (pick(i.type === "text" && /\d/.test(i.text) ? { type: "unsupported" } : i, [{ id: "same", title: c.t.sameNumber }]) ? c.answers.phone
    : i.type === "text" ? readMobile(i.text) ?? new Again(c.t.badMobile) : undefined),
  next: create,
};

async function create(c: StepCtx): Promise<null> {
  const a = c.answers, broker = a.role === "broker";
  const [u] = await c.sql`insert into users (role_id, full_name, mobile, mobile_verified_at)
    values ((select id from roles where code = ${broker ? "broker" : "seller"}), ${a.name}, ${a.phone}, ${c.now})
    on conflict (mobile) do nothing returning id`;
  if (!u) { a.end = c.t.numberElsewhere; return null; }                     // taken on the web in the meantime
  if (broker) await c.sql`insert into broker_profiles (user_id, agency_name, business_address, city_id, business_phone)
    values (${u.id}, ${a.agency}, ${a.address}, ${a.city}, ${a.businessPhone})`;
  await c.sql`insert into user_consents (user_id, purpose, version) values (${u.id}, 'chat_privacy', ${NOTICE_VERSION}), (${u.id}, 'age_18_plus', ${NOTICE_VERSION})`;
  await c.sql`update wa_contacts set user_id = ${u.id} where id = ${c.contactId}`;
  c.contact.userId = u.id;
  a.made = true;
  return null;
}

/** CAC-001..004. Needs `answers.intent` from the menu. */
export const signup: Flow = {
  first: (c) => (ownMobile(c) ? "number" : "mobile"),
  steps: {
    number, mobile, code, role, city, businessPhone,
    name: words((c) => c.t.askName, 2, 100, (c) => (c.answers.role === "broker" ? "agency" : create(c))),
    agency: words((c) => c.t.askAgency, 2, 120, () => "address"),
    address: words((c) => c.t.askBusinessAddress, 5, 300, () => "city"),
  },
  // AUTH-004 (CHG-014): no approval, so the listing questions begin as soon as the account is made (CAC-001)
  finish(c) {
    if (!c.answers.made) return text(c.answers.end);
    c.note = c.t.accountMade;
    return { go: "listing", answers: { intent: c.answers.intent } };
  },
};

export interface Account { id: number; role: "seller" | "broker"; fullName: string; chatOnly: boolean }
export async function accountOf(c: Pick<StepCtx, "sql" | "contact">): Promise<Account | null> {
  if (!c.contact.userId) return null;
  const [u] = await c.sql`select u.id, r.code as role, u.full_name, u.password_hash is null as chat_only
    from users u join roles r on r.id = u.role_id where u.id = ${c.contact.userId}`;
  return (u as Account | undefined) ?? null;
}
