import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import sharp from "sharp";
import type { Input, Reply } from "./types.js";

/** The WhatsApp adapter: the only file that knows Meta's formats (WAC-005, WAC-008). */

export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
/** WAC-002 */
export const sign = (body: Buffer | string, appSecret: string) => "sha256=" + createHmac("sha256", appSecret).update(body).digest("hex");

// ---------------------------------------------------------------- incoming
export interface Sender { waUserId?: string; phone?: string; name?: string }
export interface MessageEvent { kind: "message"; key: string; sender: Sender; payload: any }
export interface StatusEvent { kind: "status"; key: string; payload: any }

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/** One webhook call can hold several messages and statuses. Anything we do not recognise is left out (WAC-003). */
export function readWebhook(body: any, phoneNumberId: string): (MessageEvent | StatusEvent)[] {
  const out: (MessageEvent | StatusEvent)[] = [];
  for (const entry of list(body?.entry)) for (const change of list(entry?.changes)) {
    const v = change?.value;
    if (change?.field !== "messages" || v?.metadata?.phone_number_id !== phoneNumberId) continue;
    for (const m of list(v.messages)) {
      const waUserId = str(m?.from_user_id), phone = str(m?.from);
      if (!str(m?.id) || (!waUserId && !phone)) continue;
      const contact = list(v.contacts).find((c) => (waUserId && c?.user_id === waUserId) || (phone && c?.wa_id === phone));
      out.push({ kind: "message", key: m.id, sender: { waUserId, phone, name: str(contact?.profile?.name)?.slice(0, 100) }, payload: m });
    }
    for (const s of list(v.statuses))
      if (str(s?.id) && str(s?.status)) out.push({ kind: "status", key: `${s.id}:${s.status}`, payload: s });
  }
  return out;
}

/** null = never answered (reactions, system notices). */
export function readInput(m: any): Input | null {
  switch (m?.type) {
    case "text": return { type: "text", text: String(m.text?.body ?? "") };
    case "interactive": {
      const r = m.interactive?.button_reply ?? m.interactive?.list_reply;
      return r?.id ? { type: "choice", id: String(r.id), title: String(r.title ?? "") } : { type: "unsupported" };
    }
    case "button": return { type: "choice", id: String(m.button?.payload ?? m.button?.text ?? ""), title: String(m.button?.text ?? "") };   // on a template
    case "location": {
      const l = m.location;
      return Number.isFinite(l?.latitude) && Number.isFinite(l?.longitude)
        ? { type: "location", lat: l.latitude, lng: l.longitude, name: str(l.name), address: str(l.address) } : { type: "unsupported" };
    }
    case "image": case "document": case "video": case "audio": {
      const x = m[m.type];
      const kind = ({ image: "photo", document: "document", video: "video", audio: "voice" } as const)[m.type as "image" | "document" | "video" | "audio"];
      return str(x?.id) ? { type: "media", kind, mediaId: x.id, mime: str(x.mime_type), caption: str(x.caption) } : { type: "unsupported" };
    }
    case "contacts": {
      const c = m.contacts?.[0];
      return { type: "contact", name: str(c?.name?.formatted_name), phone: str(c?.phones?.[0]?.wa_id) ?? str(c?.phones?.[0]?.phone) };
    }
    case "reaction": case "system": return null;
    default: return { type: "unsupported" };
  }
}

/** WAC-006: Meta's notice that a person changed their number. */
export function readIdentityChange(m: any): { waUserId?: string; phone?: string } | null {
  const s = m?.type === "system" ? m.system : null;
  if (s?.type !== "user_changed_user_id" && s?.type !== "user_changed_number") return null;
  return { waUserId: str(s.user_id), phone: str(s.wa_id) };
}

/** WAC-005: where a click-to-WhatsApp ad chat came from. */
export function readAd(m: any): Record<string, string> | null {
  const r = m?.referral;
  if (!r) return null;
  const ad = { sourceType: str(r.source_type), sourceId: str(r.source_id), headline: str(r.headline), clickId: str(r.ctwa_clid) };
  return Object.fromEntries(Object.entries(ad).filter(([, v]) => v)) as Record<string, string>;
}

// ---------------------------------------------------------------- outgoing
const len = (s: string) => [...s].length;
function fit(what: string, s: string, max: number) {
  if (!s || len(s) > max) throw new Error(`WhatsApp limit: ${what} must be 1–${max} characters, got ${len(s)}: "${s.slice(0, 40)}"`);
  return s;
}
function distinct(what: string, options: { id: string; title: string }[], max: number) {
  if (!options.length || options.length > max) throw new Error(`WhatsApp limit: ${what} must be 1–${max}, got ${options.length}`);
  if (new Set(options.map((o) => o.id)).size !== options.length) throw new Error(`WhatsApp limit: ${what} need different ids`);
}

/** WAC-008: too long is an error, never silently cut. */
export function toWhatsApp(r: Reply): Record<string, unknown> {
  if (r.type === "text") return { type: "text", text: { body: fit("text", r.text, 4096), preview_url: false } };
  const body = { text: fit("body", r.text, 1024) };
  if (r.type === "buttons") {
    distinct("buttons", r.buttons, 3);
    return { type: "interactive", interactive: { type: "button", body, action: {
      buttons: r.buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: fit("button title", b.title, 20) } })) } } };
  }
  distinct("list rows", r.rows, 10);
  return { type: "interactive", interactive: { type: "list", body, action: { button: fit("list button", r.button, 20), sections: [{
    rows: r.rows.map((x) => ({ id: x.id, title: fit("row title", x.title, 24), ...(x.description ? { description: fit("row description", x.description, 72) } : {}) })) }] } } };
}

/** An approved template; `buttons` are its quick replies' ids in order, "stop" last (NTF-001, NTF-002). */
export function toTemplate(name: string, language: string, params: string[], buttons: string[]): Record<string, unknown> {
  return { type: "template", template: { name, language: { code: language }, components: [
    { type: "body", parameters: params.map((text) => ({ type: "text", text })) },
    ...buttons.map((payload, i) => ({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload }] })),
  ] } };
}

/** `retry` = worth trying again (Meta is down, or we are sending too fast). */
export class SendError extends Error {
  constructor(message: string, readonly retry: boolean) { super(message); }
}
const MAX_MEDIA = 10 * 1024 * 1024;
export interface WaClient {
  send(to: { phone?: string | null; waUserId?: string | null }, message: Record<string, unknown>): Promise<string>;
  /** A photo or file someone sent. Meta's links are short-lived, so it is fetched at once. */
  media(id: string): Promise<Buffer>;
}

// Meta error codes for "try later": API busy, app or number rate limits, pair rate limit, temporary failures.
const TRY_LATER = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131056, 133004]);

export function cloudClient(c: { accessToken: string; phoneNumberId: string; graphVersion: string }): WaClient {
  const url = `https://graph.facebook.com/${c.graphVersion}/${c.phoneNumberId}/messages`;
  return {
    async send(to, message) {
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST", signal: AbortSignal.timeout(15_000),
          headers: { "content-type": "application/json", authorization: `Bearer ${c.accessToken}` },
          body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual",
            ...(to.phone ? { to: to.phone } : { recipient: to.waUserId }), ...message }),
        });
      } catch (e) { throw new SendError(`network: ${(e as Error).message}`, true); }
      const json: any = await res.json().catch(() => ({}));
      const id = json?.messages?.[0]?.id;
      if (res.ok && id) return id;
      const code = Number(json?.error?.code ?? 0);
      throw new SendError(`${code || res.status}: ${String(json?.error?.message ?? "no message id").slice(0, 300)}`, res.status === 429 || res.status >= 500 || TRY_LATER.has(code));
    },
    async media(id) {
      const get = async (u: string) => {
        const res = await fetch(u, { headers: { authorization: `Bearer ${c.accessToken}` }, signal: AbortSignal.timeout(20_000) })
          .catch((e: Error) => { throw new SendError(`network: ${e.message}`, true); });
        if (!res.ok) throw new SendError(`media ${res.status}`, res.status === 429 || res.status >= 500);
        return res;
      };
      const info: any = await (await get(`https://graph.facebook.com/${c.graphVersion}/${encodeURIComponent(id)}?phone_number_id=${c.phoneNumberId}`)).json();
      if (typeof info?.url !== "string" || Number(info.file_size) > MAX_MEDIA) throw new SendError("media: no link, or larger than 10 MB", false);
      return Buffer.from(await (await get(info.url)).arrayBuffer());
    },
  };
}

/** WAC-010 local mode: nothing leaves this computer; replies are in `wa_messages` and shown in the log. */
export const localClient = (show: (text: string) => void): WaClient => ({
  async send(_to, message) { show(JSON.stringify(message)); return `local-${randomUUID()}`; },
  /** `pnpm bot:chat` has no camera: every "photo" is a different made-up picture. */
  async media() {
    const w = 800, h = 600, px = randomBytes(w * h * 3), blocks = randomBytes(90);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
      const at = (y * w + x) * 3 + k;
      px[at] = Math.min(255, 20 + blocks[(Math.floor(y / 120) * 6 + Math.floor(x / 134)) * 3 + k] * 0.7 + px[at] / 6);
    }
    return sharp(px, { raw: { width: w, height: h, channels: 3 } }).jpeg().toBuffer();
  },
});
