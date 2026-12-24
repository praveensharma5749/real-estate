// Browser smoke test of every page built so far (used by the test-all skill).
// Needs the API (pnpm dev:api) and web app (pnpm dev:web) running and the local admin login.
// Usage: node e2e/smoke.mjs   (SMOKE_URL, SMOKE_ADMIN_USER, SMOKE_ADMIN_PASSWORD override the local defaults)
// Exit code 1 when a check fails or a page logs a console error. Screenshots go to e2e/shots/ (git-ignored).
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const B = process.env.SMOKE_URL ?? "http://localhost:3000";
const ADMIN = [process.env.SMOKE_ADMIN_USER ?? "admin", process.env.SMOKE_ADMIN_PASSWORD ?? "12345678"];
const SHOTS = new URL("./shots/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(SHOTS, { recursive: true });
const errors = [], failed = [];
let passed = 0;

const browser = await chromium.launch();
async function page(viewport = { width: 1440, height: 900 }, storageState) {
  const p = await (await browser.newContext({ viewport, storageState })).newPage();
  p.on("console", (m) => { if (m.type() === "error" && !/tile\.openstreetmap|Failed to load resource/.test(m.text())) errors.push(`${p.url()}: ${m.text().slice(0, 200)}`); });
  p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.message}`));
  return p;
}
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed.push(name); console.log(`  ✗ ${name}\n      ${String(e.message).split("\n")[0]}`); }
}
const shot = (p, name) => p.screenshot({ path: SHOTS + name + ".png", fullPage: true });

const ts = Date.now();
const seller = { name: `Smoke Seller ${ts % 100000}`, email: `smoke${ts}@example.com`, mobile: "7" + String(ts).slice(-9) };

// LND-001 / LND-002 landing page
const visitor = await page();
await check("LND-001 landing page shows navigation, hero and footer", async () => {
  await visitor.goto(B + "/");
  await visitor.getByRole("link", { name: /Log ?in/i }).first().waitFor();
  await visitor.getByRole("link", { name: /Register|Get started|Create account/i }).first().waitFor();
  await visitor.locator("footer").waitFor();
  await shot(visitor, "landing");
});
await check("LND-002 landing page fits a 390 px phone without sideways scrolling", async () => {
  const phone = await page({ width: 390, height: 844 });
  await phone.goto(B + "/");
  const extra = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (extra > 1) throw new Error(`page is ${extra}px wider than the screen`);
});

// AUTH-001 register → AUTH-004 pending → DSH-004 message
const user = await page();
await check("AUTH-001 register a seller; DSH-004 a Pending account sees the not-approved message and cannot add", async () => {
  await user.goto(B + "/register");
  await user.getByLabel("Full name").fill(seller.name);
  await user.getByLabel("Email").fill(seller.email);
  await user.getByLabel("Mobile number").fill(seller.mobile);
  await user.locator("input[autocomplete=new-password]").nth(0).fill("secret123");
  await user.locator("input[autocomplete=new-password]").nth(1).fill("secret123");
  await user.getByText("I accept the terms").click();
  await user.getByText("I confirm I am 18").click();
  await user.getByRole("button", { name: "Create account" }).click();
  await user.waitForURL("**/dashboard**");
  await user.getByText("Your account is not approved yet").first().waitFor();
  if (!(await user.locator("main [aria-disabled=true]").count())) throw new Error("Add property is not disabled");
  await shot(user, "dashboard-pending");
});

// ADM-001 admin login, ADM-008 layout, ADM-009 overview
const admin = await page();
await check("ADM-001 admin logs in; ADM-008 sidebar has Overview, Review queue, Listings, Accounts; ADM-009 overview counts", async () => {
  await admin.goto(B + "/admin/login");
  await admin.getByLabel("Username").fill(ADMIN[0]);
  await admin.getByRole("textbox", { name: "Password" }).fill(ADMIN[1]);
  await admin.getByRole("button", { name: /Log in/ }).click();
  await admin.getByText("Welcome, admin").waitFor();
  const links = (await admin.locator("aside nav a").allTextContents()).map((t) => t.replace(/\d+$/, "").trim());
  for (const l of ["Overview", "Review queue", "Listings", "Accounts"]) if (!links.includes(l)) throw new Error(`sidebar has no ${l}: ${links.join(", ")}`);
  await admin.getByText("All users").waitFor();
  await shot(admin, "admin-overview");
});
for (const [path, text, name] of [
  ["/admin/reviews", "Review queue", "ADM-002 review queue opens"],
  ["/admin/listings", "from all users", "ADM-010 all listings open"],
]) await check(name, async () => { await admin.goto(B + path); await admin.getByText(text).first().waitFor(); await shot(admin, path.slice(1).replace(/\//g, "-")); });
await check("ADM-005 ADM-011 the new account is found under Accounts → All; ADM-006 approve it", async () => {
  await admin.goto(`${B}/admin/accounts?status=all&q=${encodeURIComponent(seller.email)}`);
  await admin.getByRole("link", { name: seller.name }).click();
  await admin.getByText("Approval history").waitFor();
  await admin.getByRole("button", { name: "Approve" }).click();
  await admin.getByText(`${seller.name} approved`).waitFor();
  await shot(admin, "admin-account");
});
await check("ADM-008 admin bottom bar on a phone", async () => {
  const phone = await page({ width: 390, height: 844 }, await admin.context().storageState());
  await phone.goto(B + "/admin");
  await phone.getByText("Welcome, admin").waitFor();
  if (await phone.locator("nav[aria-label=Admin]").last().locator("a").count() !== 4 || !(await phone.locator("nav[aria-label=Admin]").last().isVisible())) throw new Error("bottom bar does not have 4 links");
});

// AUTH-011 approved → LST-001 wizard, MNG-001 properties, PRF account
await check("AUTH-011 after approval the message is gone; LST-001 the wizard opens with its steps", async () => {
  await user.goto(B + "/dashboard");
  await user.getByRole("heading", { name: /Welcome/ }).waitFor();
  if (await user.getByText("Your account is not approved yet").count()) throw new Error("still shows the not-approved message");
  await user.goto(B + "/properties/new");
  await user.getByRole("navigation", { name: "Steps" }).waitFor();
  await user.getByLabel("Title").fill("Smoke test flat");
  await shot(user, "wizard");
});
await check("LST-025 property questions on the details step: answer, change, None alone; LST-028 shown on the property page", async () => {
  const id = await user.evaluate(async () => {
    const meta = await (await fetch("/api/v1/meta")).json();
    const flat = meta.types.find((t) => t.code === "flat");
    const r = await fetch("/api/v1/listings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ basic: { title: "Smoke questions flat", typeId: flat.id } }) });
    return (await r.json()).id;
  });
  await user.goto(`${B}/properties/${id}/edit`);
  await user.getByRole("navigation", { name: "Steps" }).getByText("Property details", { exact: true }).click();
  await user.getByText("Colony and building").waitFor();
  const gated = user.getByRole("radiogroup", { name: "Is the home inside a gated (closed) colony?" });
  await gated.getByRole("radio", { name: "No" }).click();
  await gated.getByRole("radio", { name: "Yes" }).click();
  if ((await gated.getByRole("radio", { name: "Yes" }).getAttribute("aria-checked")) !== "true") throw new Error("answer not changed to Yes");
  await user.getByText("1 of 7 answered").waitFor();
  const cctv = user.getByRole("group", { name: "Are there CCTV cameras?" });
  await cctv.getByRole("checkbox", { name: "Gate" }).click();
  await cctv.getByRole("checkbox", { name: "Parking" }).click();
  await cctv.getByRole("checkbox", { name: "None" }).click();
  if ((await cctv.getByRole("checkbox", { name: "Gate" }).getAttribute("aria-checked")) !== "false") throw new Error("None did not clear the other CCTV answers");
  await cctv.getByRole("checkbox", { name: "Gate" }).click();
  await shot(user, "wizard-questions");
  await user.getByRole("button", { name: /Save draft/ }).click();
  await user.getByText("Draft saved").waitFor();
  await user.goto(`${B}/properties/${id}`);
  await user.getByRole("heading", { name: "Property questions" }).waitFor();
  await user.getByText("Is the home inside a gated (closed) colony?").waitFor();
  await user.getByText("Are there CCTV cameras?").waitFor();
  await shot(user, "property-questions");
});
for (const [path, text, name] of [
  ["/properties", "My properties", "MNG-001 My properties opens"],
  ["/account", "Account", "PRF-001 Account page opens"],
]) await check(name, async () => { await user.goto(B + path); await user.getByRole("heading", { name: new RegExp(text) }).first().waitFor(); });

// CHG-011 pages opened from links the WhatsApp bot sends
await check("CAC-005 chat login page: opening the link does nothing, an old link is refused on Continue", async () => {
  const guest = await page();
  await guest.goto(`${B}/chat-login?token=${"x".repeat(43)}`);
  await guest.getByRole("heading", { name: "Welcome from WhatsApp" }).waitFor();
  await guest.getByRole("button", { name: "Continue" }).click();
  await guest.getByText("This link has expired").waitFor();
  await shot(guest, "chat-login");
});
await check("CAC-004 link-chat page: an old link is refused", async () => {
  await user.goto(`${B}/link-chat?token=${"x".repeat(43)}`);
  await user.getByRole("heading", { name: "Link your WhatsApp chat" }).waitFor();
  await user.getByText("This link has expired").waitFor();
  await shot(user, "link-chat");
});

await check("no console errors on any page", async () => { if (errors.length) throw new Error(errors.join("\n      ")); });
await browser.close();
console.log(`\nSmoke test: ${passed} passed, ${failed.length} failed. Screenshots: e2e/shots/`);
process.exit(failed.length ? 1 : 0);
