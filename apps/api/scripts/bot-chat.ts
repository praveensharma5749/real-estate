import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { loadConfig } from "../src/config.js";
import { makeDb } from "../src/db.js";
import { sign } from "../src/bot/whatsapp.js";

// Talk to the local bot from a terminal (WAC-010). The API must be running: pnpm dev:api
// Your messages go through the real webhook, signed like Meta's. Another person: pnpm bot:chat 919800000002
const config = loadConfig(), wa = config.whatsapp;
if (wa?.mode !== "local") { console.error("This only works in local mode (no WhatsApp settings)."); process.exit(1); }
const phone = process.argv[2] ?? "919800000001";
const sql = makeDb(config.databaseUrl);
let last: number = (await sql`select coalesce(max(id), 0) as id from wa_messages`)[0].id;
let options: { id: string; title: string; description?: string }[] = [];

function show(m: any) {
  const i = m.interactive;
  console.log(`\nBot: ${i ? i.body.text : m.text?.body ?? JSON.stringify(m)}`);
  options = i?.type === "list" ? i.action.sections[0].rows : i?.type === "button" ? i.action.buttons.map((b: any) => b.reply) : [];
  options.forEach((o, n) => console.log(`  ${n + 1}. ${o.title}${o.description ? ` (${o.description})` : ""}`));
}
async function send(text: string) {
  const o = options[Number(text) - 1], pinAt = /^pin ([\d.]+)[, ]+([\d.]+)$/.exec(text);
  const message = { id: `chat-${randomUUID()}`, from: phone, from_user_id: `IN.${phone}`, timestamp: String(Math.floor(Date.now() / 1000)),
    ...(o ? { type: "interactive", interactive: { type: "list_reply", list_reply: o } } : /^photos?( \d+)?$/.test(text) ? { type: "image", image: { id: "local", mime_type: "image/jpeg" } }
      : pinAt ? { type: "location", location: { latitude: Number(pinAt[1]), longitude: Number(pinAt[2]) } } : { type: "text", text: { body: text } }) };
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "0", changes: [{ field: "messages", value: {
    messaging_product: "whatsapp", metadata: { phone_number_id: wa!.phoneNumberId },
    contacts: [{ profile: { name: "Local tester" }, wa_id: phone, user_id: `IN.${phone}` }], messages: [message] } }] }] });
  const res = await fetch(`http://localhost:${config.port}/webhooks/whatsapp`, { method: "POST", body,
    headers: { "content-type": "application/json", "x-hub-signature-256": sign(body, wa!.appSecret) } });
  if (!res.ok) throw new Error(`The API answered ${res.status}`);
  for (let i = 0, quiet = 0; i < 40 && quiet < 3; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const rows = await sql`select m.id, m.content from wa_messages m join wa_contacts c on c.id = m.contact_id
      where c.phone = ${phone} and m.direction = 'out' and m.id > ${last} order by m.id`;
    for (const r of rows) { show(r.content); last = r.id; quiet = 1; }
    if (quiet && !rows.length) quiet++;
    if (!rows.length && !(await sql`select 1 from wa_contacts where phone = ${phone}`).length) {
      options = []; console.log("\n(The bot said goodbye and erased this person. Write again to start as someone new.)"); return;
    }
  }
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log("Type a message, or an option's number. \"photo\" sends a made-up picture, \"pin 26.91 75.74\" a location. SMS codes are in the API's log. Ctrl+C to leave.");
rl.setPrompt("\nYou: "); rl.prompt();
for await (const line of rl) {
  if (line.trim()) await send(line.trim()).catch((e) => console.error(String(e.cause?.code ?? e.message), "— is the API running? (pnpm dev:api)"));
  rl.prompt();
}
await sql.end();
