import type { Input, Lang, Reply } from "./types.js";
import { T, type Texts } from "./text.js";
import type { Sql } from "../db.js";

/** A flow is a list of steps; a step is one question (CNV-002). */
export interface StepCtx {
  sql: Sql;                       // the transaction this message is handled in
  contactId: number;
  lang: Lang; t: Texts;
  answers: Record<string, unknown>;
  webBaseUrl: string;
  now: Date;
}
export interface Step {
  ask(c: StepCtx): Reply | Promise<Reply>;
  /** The answer, or undefined when it was not understood. */
  read(input: Input, c: StepCtx): unknown;
  /** Next step's name, or null when the flow is finished. Runs after the answer is in `answers`. */
  next(c: StepCtx): string | null | Promise<string | null>;
  /** CNV-009: the answer must never be stored. Use it in `next`; it is dropped afterwards. */
  secret?: boolean;
}
export interface Flow { first: string; steps: Record<string, Step>; finish(c: StepCtx): Reply | Promise<Reply> }
export type Flows = Record<string, Flow>;

export interface Session { flow: string; step: string; answers: Record<string, unknown> }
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

export async function begin(flows: Flows, name: string, c: StepCtx): Promise<Turn> {
  const flow = flows[name];
  c.answers = {};
  return { replies: [await flow.steps[flow.first].ask(c)], session: { flow: name, step: flow.first, answers: {} } };
}

/** One message in, replies and the new session out. `home` is the flow used when nothing is in progress. */
export async function turn(flows: Flows, home: string, saved: Session | null, input: Input, c: StepCtx): Promise<Turn> {
  let s = known(flows, saved);
  const fresh = !s;
  s ??= { flow: home, step: flows[home].first, answers: {} };
  const flow = flows[s.flow], step = flow.steps[s.step];
  c.answers = { ...s.answers };

  const answer = await step.read(input, c);
  if (answer === undefined) {
    const q = await step.ask(c);
    // CNV-001: "Hi" is not a wrong answer, so a first message gets the plain question.
    return fresh ? { replies: [q], session: s }
      : { replies: [{ ...q, text: `${c.t.sorry}\n\n${q.text}` }], session: s, repeated: true, secret: step.secret };
  }
  c.answers[s.step] = answer;
  const next = await step.next(c);
  if (step.secret) delete c.answers[s.step];
  if (next === null) return { replies: [await flow.finish(c)], session: null, secret: step.secret };
  return { replies: [await flow.steps[next].ask(c)], session: { flow: s.flow, step: next, answers: c.answers }, secret: step.secret };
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
