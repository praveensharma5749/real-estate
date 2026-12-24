# ADR-0012: Property questions as master data with a constrained answers table
Status: Accepted        Date: 2026-12-24
## Context      CHG-013 adds 49 optional multiple-choice questions to the listing form (LST-025..028), in six groups, each with a fixed set of answers; two questions take several answers. BR-002 and ADR-0006 say lists like these are data, not code. ADR-0006 rejected an entity-attribute-value table for the main listing fields because it gives weak validation.
## Options
1. One typed column per question in a new `listing_questions` table (49 columns). Pro: like ADR-0006's typed fields. Con: every new question or option is a migration and a code change; options still need their own lists.
2. Questions and options as master data (`property_question_sections`, `property_questions`, `property_question_options`, `property_question_categories`) and one row per chosen option in `listing_question_answers (listing_id, question_id, option_id)`. A composite foreign key to `property_question_options (question_id, id)` makes the database refuse an option that belongs to another question; the server checks single choice and "None" (LST-027).
3. A JSON column on `listings`. Pro: one column. Con: no foreign keys; the database cannot check answers.
## Decision     Option 2. Unlike a free EAV table, every answer is a foreign key to a known option, so the database keeps answers valid; the API checks the rest with the same master data the form reads. Which categories see a question is data (A31: residential only for now).
## Consequences Adding a question, an option or a category is data only. Answers are not typed values (no numbers or free text); a question that needs one would need its own design. Answers are optional, so publish rules, duplicate checks and listing by chat are unchanged.
## Affects      LST-025..028, BR-002; specs/listings/spec.md; supabase/migrations/20261224142626_property_questions.sql
