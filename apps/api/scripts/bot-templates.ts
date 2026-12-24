import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { T } from "../src/bot/text.js";
import { TEMPLATES, type Template } from "../src/bot/templates.js";

// NTF-008: writes the submission sheet for WhatsApp Manager from src/bot/templates.ts
const out = [
  "# WhatsApp templates to submit", "",
  "Made by `pnpm bot:templates` from `apps/api/src/bot/templates.ts`; change the wording there, not here.",
  "The Hindi is a first draft and needs a native review before it is submitted (B4).",
  `Submit each one in English (\`en\`) and Hindi (\`hi\`) with **quick reply** buttons: any listed under it, in that order, then "${T.en.stopButton}" / "${T.hi.stopButton}" last.`,
  "When Meta approves one, add its row: `insert into wa_templates (name, language, status) values ('visit_reminder', 'en', 'approved');`", "",
];
for (const [name, t] of Object.entries<Template>(TEMPLATES)) out.push(`## ${name}`, `${t.category === "utility" ? "Utility" : "Marketing"} · ${t.for}`, "",
  `- English: ${t.body.en}`, `- Hindi: ${t.body.hi}`, `- Samples: ${t.examples.map((e, i) => `{{${i + 1}}} = ${e}`).join("; ")}`,
  ...(t.buttons ? [`- Buttons: ${t.buttons.map((b) => `"${b.title.en}" / "${b.title.hi}"`).join("; ")}`] : []), "");
writeFileSync(join(import.meta.dirname, "../../../docs/whatsapp-templates.md"), out.join("\n"));
console.log(`Wrote docs/whatsapp-templates.md (${Object.keys(TEMPLATES).length} templates)`);
