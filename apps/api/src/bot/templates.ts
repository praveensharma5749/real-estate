import type { Lang } from "./types.js";

/**
 * NTF-008: the only place template wording lives. `pnpm bot:templates` writes docs/whatsapp-templates.md for submission.
 * Hindi is a first draft and needs a native review before it is submitted (B4). Requirement IDs are the handoff brief's.
 */
export interface Template {
  category: "utility" | "marketing";
  for: string;
  examples: string[];                    // Meta asks for one sample per value
  body: Record<Lang, string>;
  /** Quick replies shown before "Stop updates" (at most 2). */
  buttons?: { id: string; title: Record<Lang, string> }[];
}
const flat = "2 BHK in Vaishali Nagar (PR-100001)", hours = "Sat 23 Jan, 11:00 am";

export const TEMPLATES = {
  listing_check: { category: "utility", for: "OWN-12 freshness check", examples: [flat, "30 January"], body: {
    en: "Is {{1}} still available? Reply YES to keep it live. If we don't hear from you by {{2}}, the listing will be paused.",
    hi: "क्या {{1}} अभी भी उपलब्ध है? चालू रखने के लिए YES लिखें। {{2}} तक जवाब नहीं मिला तो लिस्टिंग रोक दी जाएगी।" } },
  visit_confirmed: { category: "utility", for: "SVS-02, VIS-01 visit booked", examples: [flat, hours], body: {
    en: "Your visit to {{1}} is booked for {{2}}. Reply here if you need to change it.",
    hi: "नमस्ते, {{1}} के लिए आपकी विज़िट {{2}} को तय है। बदलना हो तो यहाँ जवाब दें।" } },
  visit_reminder: { category: "utility", for: "SVS-02, SGR-04 one day and two hours before, both sides", examples: [flat, hours], body: {
    en: "Reminder: the visit to {{1}} is on {{2}}. Are you coming?",
    hi: "याद दिला दें: {{1}} की विज़िट {{2}} को है। क्या आप आ रहे हैं?" },
    buttons: [{ id: "visit_yes", title: { en: "Coming", hi: "आ रहा/रही हूँ" } }, { id: "visit_no", title: { en: "Can't make it", hi: "नहीं आ पाऊँगा/गी" } }] },
  visit_changed: { category: "utility", for: "SVS-01 visit moved or cancelled by the other side (missing from the brief's list)", examples: [flat, hours, "cancelled"], body: {
    en: "Your visit to {{1}} on {{2}} was {{3}}. Reply here to pick another time.",
    hi: "आपकी विज़िट में बदलाव: {{1}}, {{2}}, {{3}}। दूसरा समय चुनने के लिए यहाँ जवाब दें।" } },
  visit_feedback: { category: "utility", for: "VIS-05 after a visit (missing from the brief's list)", examples: [flat], body: {
    en: "Did {{1}} match its listing when you visited? Reply YES or NO.",
    hi: "विज़िट पर क्या {{1}} लिस्टिंग जैसा ही था? YES या NO लिखें।" } },
  new_lead: { category: "utility", for: "SLD-05 new enquiry within 60 seconds", examples: [flat, "wants to move in by 1 February"], body: {
    en: "New enquiry for {{1}}: {{2}}. Reply here to see the details.",
    hi: "नमस्ते, {{1}} के लिए नई पूछताछ: {{2}}। जानकारी देखने के लिए यहाँ जवाब दें।" } },
  lead_waiting: { category: "utility", for: "SLD-06 enquiry not opened", examples: [flat, "30 minutes"], body: {
    en: "An enquiry for {{1}} has been waiting for {{2}}. Reply here to answer it.",
    hi: "नमस्ते, {{1}} की एक पूछताछ {{2}} से जवाब का इंतज़ार कर रही है। जवाब देने के लिए यहाँ लिखें।" } },
  lead_reassigned: { category: "utility", for: "SLD-06 passed to a second team member", examples: [flat], body: {
    en: "An enquiry for {{1}} has been passed to you because it was not answered. Reply here to see it.",
    hi: "नमस्ते, {{1}} की एक पूछताछ का जवाब नहीं मिला था, इसलिए वह आपको दी गई है। देखने के लिए यहाँ लिखें।" } },
  follow_up_due: { category: "utility", for: "SDB-03 follow-up reminder", examples: [flat, "today, 4:00 pm"], body: {
    en: "Follow-up due for the enquiry on {{1}}: {{2}}. Reply here to open it.",
    hi: "नमस्ते, {{1}} की पूछताछ पर फ़ॉलो-अप का समय: {{2}}। खोलने के लिए यहाँ लिखें।" } },
  daily_summary: { category: "utility", for: "SVS-07 morning summary", examples: ["23 January", "3", "2", "1"], body: {
    en: "Your summary for {{1}}: new enquiries {{2}}, visits today {{3}}, follow-ups due {{4}}. Reply here for details.",
    hi: "आपका सारांश, {{1}}: नई पूछताछ {{2}}, आज की विज़िट {{3}}, बाकी फ़ॉलो-अप {{4}}। जानकारी के लिए यहाँ लिखें।" } },
  account_approved: { category: "utility", for: "CAC-006 account approved", examples: ["Priya Sharma"], body: {
    en: "Good news, {{1}}: your account is approved. Reply here to list your property.",
    hi: "अच्छी ख़बर, {{1}}: आपका अकाउंट मंज़ूर हो गया है। अपनी प्रॉपर्टी डालने के लिए यहाँ जवाब दें।" } },
  account_rejected: { category: "utility", for: "CAC-006 account not approved", examples: ["Priya Sharma", "the agency name could not be found"], body: {
    en: "Hello {{1}}, your account was not approved. Reason: {{2}}. Reply here if you want to talk to our team.",
    hi: "नमस्ते {{1}}, आपका अकाउंट मंज़ूर नहीं हुआ। कारण: {{2}}। हमारी टीम से बात करने के लिए यहाँ जवाब दें।" } },
  listing_approved: { category: "utility", for: "LST-07 listing approved", examples: [flat], body: {
    en: "Your listing {{1}} was checked and is now live.",
    hi: "आपकी लिस्टिंग {{1}} की जाँच हो गई है और वह अब लाइव है।" } },
  listing_changes_needed: { category: "utility", for: "LST-07 listing sent back", examples: [flat, "photo 3 looks AI-generated"], body: {
    en: "Your listing {{1}} needs a change before it can go live: {{2}}. Reply here for help.",
    hi: "आपकी लिस्टिंग {{1}} में लाइव होने से पहले बदलाव चाहिए: {{2}}। मदद के लिए यहाँ लिखें।" } },
  owner_agreed: { category: "utility", for: "BRK-03, SON-09 the property owner agreed", examples: ["PR-100001"], body: {
    en: "The property owner has agreed to your listing {{1}}. Type my listings to publish it.",
    hi: "प्रॉपर्टी के मालिक ने आपकी लिस्टिंग {{1}} के लिए हाँ कह दी है। पब्लिश करने के लिए मेरी लिस्टिंग लिखें।" } },
  owner_refused: { category: "utility", for: "BRK-03, SON-09 the property owner said no", examples: ["PR-100001"], body: {
    en: "The property owner did not agree to your listing {{1}}, so it will not go live. Type my listings to see it.",
    hi: "प्रॉपर्टी के मालिक ने आपकी लिस्टिंग {{1}} के लिए मना किया है, इसलिए वह लाइव नहीं होगी। देखने के लिए मेरी लिस्टिंग लिखें।" } },
  question_for_lister: { category: "utility", for: "AI-03, OWN-15 question passed to the lister (missing from the brief's list)", examples: [flat, "Is there a power backup?"], body: {
    en: "Someone asked about {{1}}: \"{{2}}\" Reply here and we will pass on your answer.",
    hi: "किसी ने {{1}} के बारे में पूछा है: \"{{2}}\" यहाँ जवाब दें, हम उन तक पहुँचा देंगे।" } },
  answer_from_lister: { category: "utility", for: "AI-04 answer passed back (missing from the brief's list)", examples: [flat, "Yes, for the lift and lights"], body: {
    en: "You asked about {{1}}. The lister replied: \"{{2}}\" Reply here to ask more.",
    hi: "आपने {{1}} के बारे में पूछा था। जवाब मिला: \"{{2}}\" और पूछने के लिए यहाँ लिखें।" } },
  complaint_update: { category: "utility", for: "CMP-01 complaint status", examples: ["C-1042", "under review"], body: {
    en: "Update on your complaint {{1}}: it is now {{2}}. Reply here to add anything.",
    hi: "आपकी शिकायत {{1}} की स्थिति: {{2}}। कुछ जोड़ना हो तो यहाँ लिखें।" } },
  new_match: { category: "marketing", for: "ALR-01, SBY-09 one combined alert a day", examples: ["3", "2 BHK in Vaishali Nagar under ₹15,000"], body: {
    en: "We found {{1}} new homes for your search: {{2}}. Reply here to see them.",
    hi: "आपकी खोज के लिए {{1}} नए घर मिले हैं: {{2}}। देखने के लिए यहाँ लिखें।" } },
  price_drop: { category: "marketing", for: "SBY-09 price drop on a match or saved home (missing from the brief's list)", examples: [flat, "₹42 lakh"], body: {
    en: "The price of {{1}} is now {{2}}. Reply here to see it.",
    hi: "नई कीमत: {{1}} अब {{2}} में है। देखने के लिए यहाँ लिखें।" } },
  come_back: { category: "marketing", for: "Re-engagement", examples: ["Jaipur"], body: {
    en: "Still looking for a place in {{1}}? Reply here and we will pick up where you left off.",
    hi: "क्या आप अभी भी {{1}} में घर देख रहे हैं? यहाँ जवाब दें, हम वहीं से आगे बढ़ेंगे।" } },
} satisfies Record<string, Template>;
export type TemplateName = keyof typeof TEMPLATES;

export function fill(name: TemplateName, lang: Lang, params: string[]): string {
  const need = TEMPLATES[name].examples.length;
  if (params.length !== need) throw new Error(`Template ${name} needs ${need} values, got ${params.length}`);
  return TEMPLATES[name].body[lang].replace(/\{\{(\d)\}\}/g, (_, n) => params[Number(n) - 1]);
}
