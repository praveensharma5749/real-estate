import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { makeDb, type Sql } from "../src/db.js";
import { memoryStore } from "../src/storage.js";
import type { Mail } from "../src/mailer.js";
import type { GeoPoint } from "../src/geocode.js";
import type { AiChecker } from "../src/ai.js";
import { TEST_DB } from "./globalSetup.js";

/** Fake address lookup: answers from `places` (exact query text), records every query, can be made to fail. */
export interface FakeGeo { places: Map<string, GeoPoint>; queries: string[]; fail: boolean; failOn: Set<string> }
/** Fake Gemini (LST-020): answers with `verdict`, counts calls. */
export interface FakeAi { verdict: "clear" | "ai" | "fail"; calls: { kind: string; frames: number }[]; hold?: Promise<void> }  // hold: checks wait until it resolves
export interface Ctx { app: FastifyInstance; sql: Sql; mails: Mail[]; store: ReturnType<typeof memoryStore>; mail: { fail: boolean }; geo: FakeGeo; ai: FakeAi }

export async function setup(): Promise<Ctx> {
  const config = loadConfig();
  config.databaseUrl = (process.env.TEST_ADMIN_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres").replace(/\/[^/]+$/, `/${TEST_DB}`);
  const sql = makeDb(config.databaseUrl);
  testSql = sql;
  const mails: Mail[] = [];
  const store = memoryStore();
  const mail = { fail: false };
  const geo: FakeGeo = { places: new Map(), queries: [], fail: false, failOn: new Set() };
  const geocoder = { async search(q: string) { geo.queries.push(q); if (geo.fail || geo.failOn.has(q)) throw new Error("geocoder down"); return geo.places.get(q) ?? null; } };
  const ai: FakeAi = { verdict: "clear", calls: [] };
  const aiChecker: AiChecker = {
    async judge(frames, kind) {
      ai.calls.push({ kind, frames: frames.length });
      if (ai.hold) await ai.hold;
      if (ai.verdict === "fail") throw new Error("gemini down");
      return ai.verdict === "ai" ? { ai: true, reason: "Too-perfect lighting and warped window frames" } : { ai: false, reason: "Looks like a real photo" };
    },
  };
  const app = await buildApp({ config, sql, store, geocoder, aiChecker, mailer: { async send(m) { if (mail.fail) throw new Error("smtp down"); mails.push(m); } } });
  return { app, sql, mails, store, mail, geo, ai };
}

export async function clean(sql: Sql) {
  await sql`truncate users, sessions, password_reset_tokens, login_attempts, admin_sessions restart identity cascade`;
}

let n = 0;
/** A unique, valid registration body. */
export function regBody(over: Record<string, unknown> = {}) {
  n++;
  const base: Record<string, unknown> = {
    role: "seller", fullName: "Priya Sharma", email: `user${n}@example.com`,
    mobile: `98${String(70000000 + n).padStart(8, "0")}`,
    password: "secret123", confirmPassword: "secret123", acceptTerms: true, confirmAdult: true,
  };
  return { ...base, ...over };
}

export function cookieOf(res: { headers: Record<string, unknown> }): string {
  const sc = res.headers["set-cookie"];
  const first = (Array.isArray(sc) ? sc[0] : sc) as string;
  return first.split(";")[0];
}

/** Registers a user and returns their session cookie and id. */
let testSql: Sql;
/** Registers a user. AUTH-004 (CHG-006): new accounts wait for the admin; tests get an approved account unless `pending`. */
export async function register(app: FastifyInstance, over: Record<string, unknown> = {}, opts: { pending?: boolean } = {}) {
  const body = regBody(over);
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: body });
  if (res.statusCode !== 201) throw new Error(`register failed ${res.statusCode} ${res.body}`);
  const id = res.json().user.id as number;
  if (!opts.pending) await testSql`update users set approval_status = 'approved' where id = ${id}`;
  return { cookie: cookieOf(res), id, body };
}

export async function brokerCity(sql: Sql) {
  const [c] = await sql`select id from cities where name = 'Jaipur'`;
  return c.id as number;
}

import sharp from "sharp";
import type { Meta } from "../src/meta.js";

export async function meta(app: FastifyInstance): Promise<Meta> {
  return (await app.inject({ method: "GET", url: "/api/v1/meta" })).json();
}
export const byCode = <T extends { code: string }>(list: T[], code: string) => {
  const x = list.find((i) => i.code === code);
  if (!x) throw new Error(`no ${code}`);
  return x as T & { id: number };
};

export async function locality(sql: Sql, name = "Vaishali Nagar") {
  const [l] = await sql`select l.id from localities l join cities c on c.id = l.city_id where c.name = 'Jaipur' and l.name = ${name}`;
  if (!l) throw new Error(`no locality ${name}`);
  return l.id as number;
}

/** A complete flat-for-sale listing body that passes every publish rule (except photos). */
export async function flatForSale(m: Meta, sql: Sql, over: { title?: string; locality?: string; address?: string } = {}) {
  return {
    basic: { title: over.title ?? "3 BHK flat in Vaishali Nagar", description: "Sunny corner flat", typeId: byCode(m.types, "flat").id, purposeId: byCode(m.purposes, "sale").id },
    location: { localityId: await locality(sql, over.locality), address: over.address ?? "B-12, Amrapali Marg", pin: "302021", lat: 26.91, lng: 75.74 },
    details: {
      areaUnitId: byCode(m.areaUnits, "sq_ft").id, builtUpArea: 1500, bedrooms: 3, bathrooms: 2, floorNo: 2, totalFloors: 5,
      furnishingId: byCode(m.furnishing, "semi_furnished").id, constructionStatusId: byCode(m.constructionStatuses, "ready_to_move").id,
    },
    pricing: { salePrice: 4_500_000 },
  };
}

let seed = 1;
/**
 * A sharp, photo-like test image that differs from every other call (LST-016/017 checks):
 * a random 6×5 grid of coloured blocks (gives a distinct fingerprint) plus fine noise (gives sharpness).
 * Pass the same `seed` to get the same picture again.
 */
export function pictureRaw(opts: { width?: number; height?: number; seed?: number } = {}) {
  const w = opts.width ?? 800, h = opts.height ?? 600;
  let s = opts.seed ?? seed++ * 7919;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const blocks = Array.from({ length: 30 }, () => [rnd() * 200 + 20, rnd() * 200 + 20, rnd() * 200 + 20]);
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const b = blocks[Math.min(4, Math.floor((y / h) * 5)) * 6 + Math.min(5, Math.floor((x / w) * 6))];
    const noise = (rnd() - 0.5) * 50;
    for (let k = 0; k < 3; k++) px[(y * w + x) * 3 + k] = Math.max(0, Math.min(255, b[k] + noise));
  }
  return sharp(px, { raw: { width: w, height: h, channels: 3 } });
}

export async function jpeg(opts: { gps?: boolean; width?: number; seed?: number } = {}) {
  let img = pictureRaw({ width: opts.width, height: opts.width ? Math.round(opts.width * 0.75) : 600, seed: opts.seed }).jpeg();
  if (opts.gps) img = img.withExif({ IFD0: { Make: "TestCam", Copyright: "secret-owner" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "26/1 54/1 0/1" } } as any);
  return img.toBuffer();
}

export function multipartBody(file: Buffer, filename: string, contentType: string) {
  const boundary = "----retest" + Math.random().toString(16).slice(2);
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
    file, Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { payload, headers: { "content-type": `multipart/form-data; boundary=${boundary}` } };
}

/** Uploads a photo and waits for its background checks (LST-020) to finish. */
export async function upload(app: FastifyInstance, cookie: string, listingId: number, file?: Buffer, name = "p.jpg", type = "image/jpeg") {
  const mp = multipartBody(file ?? (await jpeg()), name, type);
  const res = await app.inject({ method: "POST", url: `/api/v1/listings/${listingId}/images`, payload: mp.payload, headers: { ...mp.headers, cookie } });
  await app.checks.idle();
  return res;
}

/** A JPEG carrying an XMP block, e.g. the IPTC "made by AI" label (LST-020). */
export function withXmp(jpegBuf: Buffer, xmpBody: string) {
  const ns = Buffer.from("http://ns.adobe.com/xap/1.0/\0", "latin1");
  const body = Buffer.concat([ns, Buffer.from(`<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/">${xmpBody}</rdf:Description></rdf:RDF></x:xmpmeta>`, "utf8")]);
  const len = Buffer.alloc(2); len.writeUInt16BE(body.length + 2);
  return Buffer.concat([jpegBuf.subarray(0, 2), Buffer.from([0xff, 0xe1]), len, body, jpegBuf.subarray(2)]);
}

import ffmpegPath from "ffmpeg-static";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
/** A small generated test video (LST-019). */
export async function testVideo(opts: { seconds?: number; size?: string; rate?: number; ext?: "mp4" | "webm" } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "re-vid-"));
  const out = join(dir, `v.${opts.ext ?? "mp4"}`);
  const args = ["-y", "-f", "lavfi", "-i", `testsrc=duration=${opts.seconds ?? 3}:size=${opts.size ?? "320x240"}:rate=${opts.rate ?? 10}`];
  if ((opts.ext ?? "mp4") === "mp4") args.push("-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p");
  args.push(out);
  await new Promise<void>((res, rej) => execFile(ffmpegPath as unknown as string, args, (e) => (e ? rej(e) : res())));
  const buf = await readFile(out);
  await rm(dir, { recursive: true, force: true });
  return buf;
}
export async function uploadVideo(app: FastifyInstance, cookie: string, listingId: number, file: Buffer, name = "walk.mp4", type = "video/mp4") {
  const mp = multipartBody(file, name, type);
  const res = await app.inject({ method: "POST", url: `/api/v1/listings/${listingId}/video`, payload: mp.payload, headers: { ...mp.headers, cookie } });
  await app.checks.idle();
  return res;
}
