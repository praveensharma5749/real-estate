-- CHG-003 (ADR-0008): photo fingerprint for LST-016 (duplicates, same user) and sharpness for LST-017 (blur).
-- Photos uploaded before this change keep null and are not compared (PRD A10).
alter table listing_images
  add column fingerprint bit(64),
  add column sharpness numeric(8,1);
