import type { Flows, Step, StepCtx } from "./engine.js";
import { pick, plain, setLang } from "./engine.js";
import type { Input, Option } from "./types.js";
import { edit, listing, mine, ownerConfirm } from "./listing.js";
import { accountOf, signup } from "./signup.js";
import { ALERTS_VERSION, NOTICE_VERSION } from "./text.js";

// ---------------------------------------------------------------- consents (CNV-004, CNV-005)
export type Purpose = "privacy" | "age_18_plus" | "alerts";
export async function saveConsent(c: Pick<StepCtx, "sql" | "contactId" | "lang" | "now">, purpose: Purpose, granted: boolean) {
  await c.sql`insert into wa_consents (contact_id, purpose, granted, version, language, created_at)
    values (${c.contactId}, ${purpose}, ${granted}, ${purpose === "alerts" ? ALERTS_VERSION : NOTICE_VERSION}, ${c.lang}, ${c.now})`;
}
export async function consent(sql: StepCtx["sql"], contactId: number, purpose: Purpose) {
  const [r] = await sql`select granted, version from wa_consents where contact_id = ${contactId} and purpose = ${purpose} order by id desc limit 1`;
  return r as { granted: boolean; version: string } | undefined;
}

// ---------------------------------------------------------------- menu
type Intent = "rent_out" | "find_rent" | "sell" | "buy" | "lister";
const menuRows = ({ t }: StepCtx): Option[] => [
  { id: "rent_out", title: t.rentOut, description: t.rentOutInfo },
  { id: "find_rent", title: t.findRent, description: t.findRentInfo },
  { id: "sell", title: t.sell, description: t.sellInfo },
  { id: "buy", title: t.buy, description: t.buyInfo },
  { id: "lister", title: t.lister, description: t.listerInfo },
  { id: "language", title: t.switchLang, description: t.switchLangInfo },
];

// CNV-001: whole words and phrases in English, Hinglish and Hindi. Exactly one group must match; otherwise the menu decides.
const KEYWORDS: [Intent, RegExp][] = [
  ["lister", /(^| )(broker|builder|dealer|property agent|ब्रोकर|बिल्डर|दलाल)( |$)/u],
  ["sell", /(^| )(sell|selling|bechna|bechni|bechna hai|बेचना|बेचनी)( |$)/u],
  ["buy", /(^| )(buy|buying|purchase|kharidna|kharidni|खरीदना|खरीदनी)( |$)/u],
  ["rent_out", /(^| )(rent out|to let|let out|kiraye? par dena|kiraye? pe dena|rent par dena|rent pe dena|किराये पर देना|किराए पर देना)( |$)/u],
  ["find_rent", /(^| )(find a rental|(need|want|looking for|find) .*(for|on) rent|(kiraye?|rent) (par|pe) .*chahiye|rent chahiye|kiraye? ka|किराये पर चाहिए|किराए पर चाहिए|किराये का|किराए का)( |$)/u],
];
export function intentOf(text: string): Intent | undefined {
  const t = plain(text);
  const hits = KEYWORDS.filter(([, re]) => re.test(t)).map(([i]) => i);
  return hits.length === 1 ? hits[0] : undefined;
}

const menu: Step = {
  ask: (c) => ({ type: "list", text: c.t.welcome, button: c.t.menuButton, rows: menuRows(c) }),
  read: (input, c) => pick(input, menuRows(c)) ?? (input.type === "text" ? intentOf(input.text) : undefined),
  async next(c) {
    if (c.answers.menu === "language") {
      setLang(c, c.lang === "en" ? "hi" : "en");
      await c.sql`update wa_contacts set language = ${c.lang} where id = ${c.contactId}`;
      delete c.answers.menu;
      return "menu";
    }
    const p = await consent(c.sql, c.contactId, "privacy");
    return p?.granted && p.version === NOTICE_VERSION ? null : "notice";
  },
};

const yesNo = (yes: (c: StepCtx) => string, no: (c: StepCtx) => string) => (c: StepCtx): Option[] =>
  [{ id: "yes", title: yes(c) }, { id: "no", title: no(c) }];
const readYesNo = (options: (c: StepCtx) => Option[]) => (input: Input, c: StepCtx) => {
  const id = pick(input, options(c));
  return id === undefined ? undefined : id === "yes";
};

const noticeOptions = yesNo((c) => c.t.agree, (c) => c.t.noThanks);
const notice: Step = {
  ask: (c) => ({ type: "buttons", text: c.t.notice, buttons: noticeOptions(c) }),
  read: readYesNo(noticeOptions),
  async next(c) {
    const ok = c.answers.notice === true;
    await saveConsent(c, "privacy", ok);
    if (!ok) return null;
    await saveConsent(c, "age_18_plus", true);
    return (await consent(c.sql, c.contactId, "alerts")) ? null : "alerts";
  },
};

const alertsOptions = yesNo((c) => c.t.yes, (c) => c.t.no);
const alerts: Step = {
  ask: (c) => ({ type: "buttons", text: c.t.alerts, buttons: alertsOptions(c) }),
  read: readYesNo(alertsOptions),
  async next(c) { await saveConsent(c, "alerts", c.answers.alerts === true); return null; },
};

const deleteOptions = yesNo((c) => c.t.deleteYes, (c) => c.t.deleteNo);
const confirmDelete: Step = {
  async ask(c) {
    // CAC-006: an account made here has no password, so this is the only place it can be deleted
    c.answers.all = (await accountOf(c))?.chatOnly ?? false;
    const [n] = c.answers.all ? await c.sql`select count(*)::int as n from listings where user_id = ${c.contact.userId}` : [];
    return { type: "buttons", text: n ? c.t.deleteAskAll(n.n) : c.t.deleteAsk, buttons: deleteOptions(c) };
  },
  read: readYesNo(deleteOptions),
  async next(c) {
    // The contact is deleted once the goodbye message is out (runner.ts).
    if (c.answers.confirm) await c.sql`update wa_contacts set erase_requested_at = ${c.now} where id = ${c.contactId}`;
    return null;
  },
};

export const FLOWS: Flows = {
  start: {
    first: "menu", steps: { menu, notice, alerts },
    async finish(c) {
      const say = (text: string) => ({ type: "text" as const, text });
      if (c.answers.notice === false) return say(c.t.declined);
      const intent = c.answers.menu as Intent;                                       // CNV-006
      if (intent === "find_rent" || intent === "buy") return say(c.t.searchNotOpen);
      const a = await accountOf(c);
      if (a) return { go: "listing", answers: { intent } };                                   // says so itself when the account is not approved
      if (c.svc.sms) return { go: "signup", answers: { intent } };
      return say(intent === "lister" ? c.t.listerOnWeb(c.webBaseUrl) : c.t.listOnWeb(c.webBaseUrl));       // CAC-003
    },
  },
  signup, listing, edit, mine, owner: ownerConfirm,
  delete: { first: "confirm", steps: { confirm: confirmDelete },
    finish: (c) => ({ type: "text", text: !c.answers.confirm ? c.t.kept : c.answers.all ? c.t.deletedAll : c.t.deleted }) },
};
