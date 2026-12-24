import type { Sql } from "../db.js";
import { consent } from "./flows.js";
import { T } from "./text.js";
import { TEMPLATES, fill, type Template, type TemplateName } from "./templates.js";
import type { Lang } from "./types.js";
import { toTemplate, toWhatsApp } from "./whatsapp.js";

/** Notifications we start ourselves (NTF-001..007). They are planned here, decided at sending time, and sent by the runner. */
export interface Notification {
  contactId: number; template: TemplateName; params: string[];
  /** NTF-006: names the event, e.g. `visit:42:reminder:2h:visitor`. */
  dedupeKey: string;
  urgent?: boolean; sendAfter?: Date;
  /** NTF-003: pointless after this time, e.g. a reminder once the visit has begun. */
  expiresAt?: Date;
}
const HOUR = 3_600_000, DAY = 24 * HOUR, IST = 5.5 * HOUR;
export const FREE_SERVICE_MESSAGES = 1000;
const MARKETING = Object.entries(TEMPLATES).filter(([, t]) => t.category === "marketing").map(([n]) => n);

/** Start of the India-time day / month holding `d`. */
const istDay = (d: Date) => new Date(Math.floor((d.getTime() + IST) / DAY) * DAY - IST);
const istMonth = (d: Date) => { const x = new Date(d.getTime() + IST); return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) - IST); };
/** NTF-003: 9 pm to 8 am India time. Returns when it ends, or null outside quiet hours. */
export function quietUntil(d: Date): Date | null {
  const start = istDay(d), hour = (d.getTime() - start.getTime()) / HOUR;
  if (hour < 8) return new Date(start.getTime() + 8 * HOUR);
  return hour >= 21 ? new Date(start.getTime() + DAY + 8 * HOUR) : null;
}
export const windowOpen = (lastInboundAt: Date | null, now: Date) => !!lastInboundAt && now.getTime() - lastInboundAt.getTime() < DAY;

export async function planNotification(sql: Sql, n: Notification): Promise<void> {
  fill(n.template, "en", n.params);     // wrong number of values is a bug: fail here, not at night
  // Meta refuses line breaks, tabs and runs of spaces inside template values
  const params = n.params.map((p) => p.replace(/\s+/g, " ").trim());
  await sql`insert into wa_notifications (contact_id, template, params, urgent, dedupe_key, send_after, expires_at)
    values (${n.contactId}, ${n.template}, ${params}, ${n.urgent ?? false}, ${n.dedupeKey}, ${n.sendAfter ?? new Date(0)}, ${n.expiresAt ?? null})
    on conflict (dedupe_key) do nothing`;
}

/** Decides one due notification inside the caller's transaction. True when a message was queued. */
export async function decide(tx: Sql, id: number, now: Date, dailyPeople: number): Promise<boolean> {
  const [n] = await tx`select n.*, c.language, c.last_inbound_at, c.blocked_at, c.erase_requested_at
    from wa_notifications n join wa_contacts c on c.id = n.contact_id where n.id = ${id} and n.status = 'waiting' for update of n`;
  if (!n) return false;
  const skip = async (reason: string) => { await tx`update wa_notifications set status = 'skipped', reason = ${reason} where id = ${id}`; return false; };
  const wait = async (until: Date, reason: string) => { await tx`update wa_notifications set send_after = ${until}, reason = ${reason} where id = ${id}`; return false; };

  if (n.expiresAt && n.expiresAt <= now) return skip("too late to be useful");
  if (n.blockedAt || n.eraseRequestedAt) return skip("contact blocked or being deleted");
  if (!(await consent(tx, n.contactId, "alerts"))?.granted) return skip("alerts are off");
  const quiet = n.urgent ? null : quietUntil(now);
  if (quiet) return wait(quiet, "quiet hours");

  const name = n.template as TemplateName, t: Template | undefined = TEMPLATES[name];
  if (!t) return skip("template no longer exists");
  if (t.category === "marketing") {
    const [sent] = await tx`select 1 from wa_notifications where contact_id = ${n.contactId} and status = 'sent'
      and template = any(${MARKETING}::text[]) and sent_at >= ${istDay(now)} limit 1`;
    if (sent) return wait(new Date(istDay(now).getTime() + DAY + 8 * HOUR), "one marketing message a day");
  }

  let content: Record<string, unknown>, category: string, lang = n.language as Lang;
  if (windowOpen(n.lastInboundAt, now)) {
    category = "service";
    content = toWhatsApp({ type: "buttons", text: fill(name, lang, n.params), buttons: [...(t.buttons ?? []).map((x) => ({ id: x.id, title: x.title[lang] })), { id: "stop", title: T[lang].stopButton }] });
  } else {
    const approved = (await tx`select language from wa_templates where name = ${name} and status = 'approved'`).map((r) => r.language as Lang);
    if (!approved.includes(lang)) lang = "en";
    if (!approved.includes(lang)) return skip("24-hour window closed and no approved template");
    // NTF-005: different people sent a template in the last 24 hours
    const [cap] = await tx`select count(distinct contact_id)::int as people, coalesce(bool_or(contact_id = ${n.contactId}), false) as already
      from wa_messages where template is not null and status <> 'failed' and created_at > ${new Date(now.getTime() - DAY)}`;
    if (!cap.already && cap.people >= dailyPeople) return wait(new Date(now.getTime() + HOUR), "Meta's daily limit of people");
    category = t.category;
    content = toTemplate(name, lang, n.params, [...(t.buttons ?? []).map((x) => x.id), "stop"]);
  }
  const [m] = await tx`insert into wa_messages (contact_id, direction, body, content, category, template, status, created_at, next_try_at)
    values (${n.contactId}, 'out', ${fill(name, lang, n.params)}, ${tx.json(content as any)}, ${category},
      ${category === "service" ? null : name}, 'queued', ${now}, ${now}) returning id`;
  await tx`update wa_notifications set status = 'sent', reason = null, sent_at = ${now}, message_id = ${m.id} where id = ${id}`;
  return true;
}

/** NTF-004: expected cost of one message being sent now. */
export async function costOf(tx: Sql, category: string, now: Date): Promise<string> {
  if (category === "service") {
    const [r] = await tx`select count(*)::int as n from wa_messages
      where direction = 'out' and category = 'service' and status in ('sent', 'delivered', 'read') and sent_at >= ${istMonth(now)}`;
    if (r.n < FREE_SERVICE_MESSAGES) return "0";
  }
  const [rate] = await tx`select rate from wa_rates where category = ${category} and starts_on <= ${new Date(now.getTime() + IST).toISOString().slice(0, 10)}
    order by starts_on desc limit 1`;
  return rate?.rate ?? "0";
}
