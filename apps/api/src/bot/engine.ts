import type { FastifyBaseLogger } from "fastify";
import type { AppDeps } from "../deps.js";
import type { Sql } from "../db.js";
import type { Meta } from "../meta.js";
import type { SmsSender } from "./sms.js";
import { T, type Texts } from "./text.js";
import type { Input, Lang, Reply } from "./types.js";
import type { WaClient } from "./whatsapp.js";

/** What steps may use besides the database. `app.sql` is a separate connection: its work is kept even if this turn fails. */
export interface Services { log: FastifyBaseLogger; app: AppDeps; sms: SmsSender | null; client: WaClient; ourNumber?: string }

/** A flow is a list of steps; a step is one question (CNV-002). */
export interface StepCtx {
  sql: Sql;                       // the transaction this message is handled in
  contactId: number;
  contact: { phone: string | null; profileName: string | null; userId: number | null };
  lang: Lang; t: Texts;
  answers: Record<string, any>;
  webBaseUrl: string;
  now: Date;
  svc: Services;
  /** Master data, read once per message. */
  meta?: Meta;
  /** More messages from this person are waiting, so a reply to this one may be left out. */
  more: boolean;
  /** Said before the next question, e.g. "Code sent." */
  note?: string;
}
/** Returned by `read`: ask again, but say this instead of "Sorry, I didn't get that". */
export class Again { constructor(readonly text: string) {} }
/** Returned by `finish`: carry on in another flow. */
export interface Go { go: string; answers?: Record<string, unknown> }
export interface Step {
  ask(c: StepCtx): Reply | Promise<Reply>;
  /** The answer, undefined when it was not understood, or Again with a better explanation. */
  read(input: Input, c: StepCtx): unknown;
  /** Next step's name, or null when the flow is finished. Runs after the answer is in `answers`. */
  next(c: StepCtx): string | null | Promise<string | null>;
  /** CNV-009: the answer must never be stored. Use it in `read` or `next`; it is dropped afterwards. */
  secret?: boolean;
}
export interface Flow {
  first: string | ((c: StepCtx) => string | Promise<string>);
  steps: Record<string, Step>;
  finish(c: StepCtx): Reply | Go | Promise<Reply | Go>;
  /** Checked before every step; a reply here ends the flow (e.g. the account is not approved). */
  guard?(c: StepCtx): Promise<Reply | null>;
  /** Undoes the answer of a step (CLS-002). A flow with this keeps the order of its answers in `answers.past`. */
  undo?(c: StepCtx, step: string): Promise<void>;
}
export type Flows = Record<string, Flow>;

export interface Session { flow: string; step: string; answers: Record<string, any> }
export interface Turn {
  replies: Reply[];
  session: Session | null;
  /** The person's answer was not understood; the question was only repeated. */
  repeated?: boolean;
  secret?: boolean;
}

export const isSecret = (flows: Flows, s: Session | null) => !!(s && flows[s.flow]?.steps[s.step]?.secret);

/** A session saved by an older version may name a step that no longer exists: start again rather than get stuck. */
const known = (flows: Flows, s: Session | null) => (s && flows[s.flow]?.steps[s.step] ? s : null);

async function question(flow: Flow, step: string, c: StepCtx): Promise<Reply[]> {
  const q = await flow.steps[step].ask(c);
  const note = c.note;
  c.note = undefined;
  if (!note) return [q];
  const both = `${note}\n\n${q.text}`;
  return both.length <= 1024 ? [{ ...q, text: both }] : [text(note), q];       // WhatsApp's limit with buttons
}

export async function begin(flows: Flows, name: string, c: StepCtx, answers: Record<string, unknown> = {}): Promise<Turn> {
  const flow = flows[name];
  c.answers = { ...answers };
  const stop = await flow.guard?.(c);
  if (stop) return { replies: [stop], session: null };
  const step = typeof flow.first === "string" ? flow.first : await flow.first(c);
  return { replies: await question(flow, step, c), session: { flow: name, step, answers: c.answers } };
}

/** One message in, replies and the new session out. `home` is the flow used when nothing is in progress. */
export async function turn(flows: Flows, home: string, saved: Session | null, input: Input, c: StepCtx): Promise<Turn> {
  let s = known(flows, saved);
  const fresh = !s;
  s ??= { flow: home, step: flows[home].first as string, answers: {} };
  const flow = flows[s.flow], step = flow.steps[s.step], secret = step.secret;
  c.answers = { ...s.answers };
  const stop = await flow.guard?.(c);
  if (stop) return { replies: [stop], session: null, secret };

  const answer = await step.read(input, c);
  if (answer === undefined || answer instanceof Again) {
    // CNV-001: "Hi" is not a wrong answer, so a first message gets the plain question.
    if (!fresh) c.note = answer instanceof Again ? answer.text : c.t.sorry;
    return { replies: await question(flow, s.step, c), session: { ...s, answers: c.answers }, repeated: !fresh, secret: fresh ? undefined : secret };
  }
  c.answers[s.step] = answer;
  if (flow.undo) c.answers.past = [...(c.answers.past ?? []), s.step].slice(-50);
  const next = await step.next(c);
  if (secret) delete c.answers[s.step];
  if (next !== null) return { replies: await question(flow, next, c), session: { flow: s.flow, step: next, answers: c.answers }, secret };
  const end = await flow.finish(c);
  if ("go" in end) return { ...(await begin(flows, end.go, c, end.answers)), secret };
  return { replies: [end], session: null, secret };
}

/** `back`: undoes the last answer and asks that question again. Null when this flow cannot. */
export async function back(flows: Flows, s: Session | null, c: StepCtx): Promise<Turn | null> {
  const flow = s && flows[s.flow];
  if (!s || !flow?.undo || !flow.steps[s.step]) return null;
  c.answers = { ...s.answers };
  const stop = await flow.guard?.(c);
  if (stop) return { replies: [stop], session: null };
  const past = [...(c.answers.past ?? [])] as string[], step = past.pop();
  if (!step) { c.note = c.t.noBack; return { replies: await question(flow, s.step, c), session: s }; }
  c.answers.past = past;
  await flow.undo(c, step);
  return { replies: await question(flow, step, c), session: { flow: s.flow, step, answers: c.answers } };
}

/** The chosen option's id: tapped, typed as its title, or typed as its number. */
export function pick(input: Input, options: { id: string; title: string }[]): string | undefined {
  if (input.type === "choice") return options.find((o) => o.id === input.id)?.id;
  if (input.type !== "text") return undefined;
  const t = plain(input.text);
  return (options.find((o) => plain(o.title) === t) ?? options[/^\d{1,2}$/.test(t) ? Number(t) - 1 : -1])?.id;
}

/** Lower case, no punctuation, single spaces. Keeps Hindi vowel signs. */
export const plain = (s: string) => s.normalize("NFC").toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

export const setLang = (c: StepCtx, lang: Lang) => { c.lang = lang; c.t = T[lang]; };
export const text = (t: string): Reply => ({ type: "text", text: t });
export const buttons = (t: string, ...b: [id: string, title: string][]): Reply => ({ type: "buttons", text: t, buttons: b.map(([id, title]) => ({ id, title })) });
