# WhatsApp templates to submit

Made by `pnpm bot:templates` from `apps/api/src/bot/templates.ts`; change the wording there, not here.
The Hindi is a first draft and needs a native review before it is submitted (B4).
Submit each one in English (`en`) and Hindi (`hi`) with **quick reply** buttons: any listed under it, in that order, then "Stop updates" / "अपडेट बंद करें" last.
When Meta approves one, add its row: `insert into wa_templates (name, language, status) values ('visit_reminder', 'en', 'approved');`

## listing_check
Utility · OWN-12 freshness check

- English: Is {{1}} still available? Reply YES to keep it live. If we don't hear from you by {{2}}, the listing will be paused.
- Hindi: क्या {{1}} अभी भी उपलब्ध है? चालू रखने के लिए YES लिखें। {{2}} तक जवाब नहीं मिला तो लिस्टिंग रोक दी जाएगी।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = 30 January

## visit_confirmed
Utility · SVS-02, VIS-01 visit booked

- English: Your visit to {{1}} is booked for {{2}}. Reply here if you need to change it.
- Hindi: नमस्ते, {{1}} के लिए आपकी विज़िट {{2}} को तय है। बदलना हो तो यहाँ जवाब दें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = Sat 23 Jan, 11:00 am

## visit_reminder
Utility · SVS-02, SGR-04 one day and two hours before, both sides

- English: Reminder: the visit to {{1}} is on {{2}}. Are you coming?
- Hindi: याद दिला दें: {{1}} की विज़िट {{2}} को है। क्या आप आ रहे हैं?
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = Sat 23 Jan, 11:00 am
- Buttons: "Coming" / "आ रहा/रही हूँ"; "Can't make it" / "नहीं आ पाऊँगा/गी"

## visit_changed
Utility · SVS-01 visit moved or cancelled by the other side (missing from the brief's list)

- English: Your visit to {{1}} on {{2}} was {{3}}. Reply here to pick another time.
- Hindi: आपकी विज़िट में बदलाव: {{1}}, {{2}}, {{3}}। दूसरा समय चुनने के लिए यहाँ जवाब दें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = Sat 23 Jan, 11:00 am; {{3}} = cancelled

## visit_feedback
Utility · VIS-05 after a visit (missing from the brief's list)

- English: Did {{1}} match its listing when you visited? Reply YES or NO.
- Hindi: विज़िट पर क्या {{1}} लिस्टिंग जैसा ही था? YES या NO लिखें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001)

## new_lead
Utility · SLD-05 new enquiry within 60 seconds

- English: New enquiry for {{1}}: {{2}}. Reply here to see the details.
- Hindi: नमस्ते, {{1}} के लिए नई पूछताछ: {{2}}। जानकारी देखने के लिए यहाँ जवाब दें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = wants to move in by 1 February

## lead_waiting
Utility · SLD-06 enquiry not opened

- English: An enquiry for {{1}} has been waiting for {{2}}. Reply here to answer it.
- Hindi: नमस्ते, {{1}} की एक पूछताछ {{2}} से जवाब का इंतज़ार कर रही है। जवाब देने के लिए यहाँ लिखें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = 30 minutes

## lead_reassigned
Utility · SLD-06 passed to a second team member

- English: An enquiry for {{1}} has been passed to you because it was not answered. Reply here to see it.
- Hindi: नमस्ते, {{1}} की एक पूछताछ का जवाब नहीं मिला था, इसलिए वह आपको दी गई है। देखने के लिए यहाँ लिखें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001)

## follow_up_due
Utility · SDB-03 follow-up reminder

- English: Follow-up due for the enquiry on {{1}}: {{2}}. Reply here to open it.
- Hindi: नमस्ते, {{1}} की पूछताछ पर फ़ॉलो-अप का समय: {{2}}। खोलने के लिए यहाँ लिखें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = today, 4:00 pm

## daily_summary
Utility · SVS-07 morning summary

- English: Your summary for {{1}}: new enquiries {{2}}, visits today {{3}}, follow-ups due {{4}}. Reply here for details.
- Hindi: आपका सारांश, {{1}}: नई पूछताछ {{2}}, आज की विज़िट {{3}}, बाकी फ़ॉलो-अप {{4}}। जानकारी के लिए यहाँ लिखें।
- Samples: {{1}} = 23 January; {{2}} = 3; {{3}} = 2; {{4}} = 1

## account_approved
Utility · CAC-006 account approved

- English: Good news, {{1}}: your account is approved. Reply here to list your property.
- Hindi: अच्छी ख़बर, {{1}}: आपका अकाउंट मंज़ूर हो गया है। अपनी प्रॉपर्टी डालने के लिए यहाँ जवाब दें।
- Samples: {{1}} = Priya Sharma

## account_rejected
Utility · CAC-006 account not approved

- English: Hello {{1}}, your account was not approved. Reason: {{2}}. Reply here if you want to talk to our team.
- Hindi: नमस्ते {{1}}, आपका अकाउंट मंज़ूर नहीं हुआ। कारण: {{2}}। हमारी टीम से बात करने के लिए यहाँ जवाब दें।
- Samples: {{1}} = Priya Sharma; {{2}} = the agency name could not be found

## listing_approved
Utility · LST-07 listing approved

- English: Your listing {{1}} was checked and is now live.
- Hindi: आपकी लिस्टिंग {{1}} की जाँच हो गई है और वह अब लाइव है।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001)

## listing_changes_needed
Utility · LST-07 listing sent back

- English: Your listing {{1}} needs a change before it can go live: {{2}}. Reply here for help.
- Hindi: आपकी लिस्टिंग {{1}} में लाइव होने से पहले बदलाव चाहिए: {{2}}। मदद के लिए यहाँ लिखें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = photo 3 looks AI-generated

## owner_agreed
Utility · BRK-03, SON-09 the property owner agreed

- English: The property owner has agreed to your listing {{1}}. Type my listings to publish it.
- Hindi: प्रॉपर्टी के मालिक ने आपकी लिस्टिंग {{1}} के लिए हाँ कह दी है। पब्लिश करने के लिए मेरी लिस्टिंग लिखें।
- Samples: {{1}} = PR-100001

## owner_refused
Utility · BRK-03, SON-09 the property owner said no

- English: The property owner did not agree to your listing {{1}}, so it will not go live. Type my listings to see it.
- Hindi: प्रॉपर्टी के मालिक ने आपकी लिस्टिंग {{1}} के लिए मना किया है, इसलिए वह लाइव नहीं होगी। देखने के लिए मेरी लिस्टिंग लिखें।
- Samples: {{1}} = PR-100001

## question_for_lister
Utility · AI-03, OWN-15 question passed to the lister (missing from the brief's list)

- English: Someone asked about {{1}}: "{{2}}" Reply here and we will pass on your answer.
- Hindi: किसी ने {{1}} के बारे में पूछा है: "{{2}}" यहाँ जवाब दें, हम उन तक पहुँचा देंगे।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = Is there a power backup?

## answer_from_lister
Utility · AI-04 answer passed back (missing from the brief's list)

- English: You asked about {{1}}. The lister replied: "{{2}}" Reply here to ask more.
- Hindi: आपने {{1}} के बारे में पूछा था। जवाब मिला: "{{2}}" और पूछने के लिए यहाँ लिखें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = Yes, for the lift and lights

## complaint_update
Utility · CMP-01 complaint status

- English: Update on your complaint {{1}}: it is now {{2}}. Reply here to add anything.
- Hindi: आपकी शिकायत {{1}} की स्थिति: {{2}}। कुछ जोड़ना हो तो यहाँ लिखें।
- Samples: {{1}} = C-1042; {{2}} = under review

## new_match
Marketing · ALR-01, SBY-09 one combined alert a day

- English: We found {{1}} new homes for your search: {{2}}. Reply here to see them.
- Hindi: आपकी खोज के लिए {{1}} नए घर मिले हैं: {{2}}। देखने के लिए यहाँ लिखें।
- Samples: {{1}} = 3; {{2}} = 2 BHK in Vaishali Nagar under ₹15,000

## price_drop
Marketing · SBY-09 price drop on a match or saved home (missing from the brief's list)

- English: The price of {{1}} is now {{2}}. Reply here to see it.
- Hindi: नई कीमत: {{1}} अब {{2}} में है। देखने के लिए यहाँ लिखें।
- Samples: {{1}} = 2 BHK in Vaishali Nagar (PR-100001); {{2}} = ₹42 lakh

## come_back
Marketing · Re-engagement

- English: Still looking for a place in {{1}}? Reply here and we will pick up where you left off.
- Hindi: क्या आप अभी भी {{1}} में घर देख रहे हैं? यहाँ जवाब दें, हम वहीं से आगे बढ़ेंगे।
- Samples: {{1}} = Jaipur
