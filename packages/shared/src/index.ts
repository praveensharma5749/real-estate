import { z } from "zod";

// One set of rules for the web form and the API (LST-015). Which detail fields a property type
// shows/requires is master data (ADR-0006) and is passed in as `rules`, never hard-coded here.

// ---------------------------------------------------------------- helpers
export const normaliseMobile = (s: string) => {
  const d = s.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return d.slice(2);
  if (d.length === 11 && d.startsWith("0")) return d.slice(1);
  return d;
};
const mobile = z.string().transform(normaliseMobile).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"));
const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
const password = z.string().min(8, "Use at least 8 characters").max(128)
  .regex(/[A-Za-z]/, "Include at least one letter").regex(/\d/, "Include at least one number");
const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

// ---------------------------------------------------------------- accounts (AUTH, PRF)
export const BrokerDetails = z.object({
  agencyName: z.string().trim().min(2, "Agency or company name is required").max(120),
  businessAddress: z.string().trim().min(5, "Business address is required").max(300),
  cityId: z.number().int().positive("Choose the city"),
  businessPhone: mobile,
  businessEmail: z.union([email, z.literal("")]).optional().transform((v) => (v ? v : undefined)),
  reraAgentNumber: optText(50),
});
export type BrokerDetails = z.infer<typeof BrokerDetails>;

export const Register = z.object({
  role: z.enum(["seller", "broker"]),
  fullName: z.string().trim().min(2, "Enter your full name").max(100),
  email, mobile, password,
  confirmPassword: z.string(),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "Please accept the terms and privacy notice" }) }),
  confirmAdult: z.literal(true, { errorMap: () => ({ message: "You must be 18 or older" }) }),
  broker: BrokerDetails.optional(),
}).superRefine((v, ctx) => {
  if (v.password !== v.confirmPassword) ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match" });
  if (v.role === "broker" && !v.broker) ctx.addIssue({ code: "custom", path: ["broker", "agencyName"], message: "Agency or company name is required" });
});
export type Register = z.infer<typeof Register>;

export const Login = z.object({
  identifier: z.string().trim().min(3, "Enter your email or mobile number").max(254),
  password: z.string().min(1, "Enter your password").max(128),
  remember: z.boolean().optional(),
});
export const ForgotPassword = z.object({ email });
export const ResetPassword = z.object({ token: z.string().min(20), password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });
export const UpdateProfile = z.object({ fullName: z.string().trim().min(2).max(100), mobile, broker: BrokerDetails.optional() });
export const ChangeEmail = z.object({ email, currentPassword: z.string().min(1, "Enter your current password") });
export const ChangePassword = z.object({ currentPassword: z.string().min(1, "Enter your current password"), password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });
export const DeleteAccount = z.object({ currentPassword: z.string().min(1, "Enter your password"), confirm: z.literal("DELETE", { errorMap: () => ({ message: 'Type DELETE to confirm' }) }) });

// ---------------------------------------------------------------- listings (LST)
const id = z.number().int().positive();
const area = z.number().positive("Must be more than 0").max(100_000_000);
const count = (max: number) => z.number().int().min(0).max(max);
const rupees = z.number().int("Whole rupees only").positive("Must be more than 0").max(100_000_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

/** Draft payload: every field optional, but types and ranges always checked (LST-002, LST-015). */
export const ListingInput = z.object({
  basic: z.object({
    title: z.string().trim().max(100, "At most 100 characters").optional(),
    description: z.string().trim().max(4000, "At most 4000 characters").optional(),
    categoryId: id.optional(), typeId: id.optional(), purposeId: id.optional(),
  }).default({}),
  location: z.object({
    localityId: id.optional(),
    subLocality: optText(120), address: optText(300), landmark: optText(120),
    pin: z.string().regex(/^[1-9]\d{5}$/, "PIN code must be 6 digits").optional(),
    lat: z.number().min(6, "The map pin must be in India").max(37.6, "The map pin must be in India").optional(),
    lng: z.number().min(68, "The map pin must be in India").max(97.5, "The map pin must be in India").optional(),
  }).default({}),
  details: z.object({
    areaUnitId: id.optional(),
    builtUpArea: area.optional(), carpetArea: area.optional(), superBuiltUpArea: area.optional(), plotArea: area.optional(),
    bedrooms: count(20).optional(), bathrooms: count(20).optional(), balconies: count(20).optional(),
    floorNo: z.number().int().min(-2).max(200).optional(), totalFloors: z.number().int().min(1).max(200).optional(),
    ageYears: count(200).optional(), facingId: id.optional(),
    coveredParking: count(500).optional(), openParking: count(500).optional(),
    furnishingId: id.optional(), constructionStatusId: id.optional(),
    possessionDate: isoDate.optional(), availableFrom: isoDate.optional(),
  }).default({}),
  pricing: z.object({
    salePrice: rupees.optional(), monthlyRent: rupees.optional(),
    securityDeposit: z.number().int().min(0).max(100_000_000_000).optional(),
    maintenanceMonthly: z.number().int().min(0).max(100_000_000).optional(),
    maintenanceIncluded: z.boolean().optional(),
    leasePeriodMonths: z.number().int().min(1).max(1200).optional(),
    lockInMonths: z.number().int().min(0).max(1200).optional(),
    negotiable: z.boolean().optional(),
    charges: z.array(z.object({
      name: z.string().trim().min(2, "Name the charge").max(80),
      amount: rupees, frequencyId: id,
    })).max(10, "At most 10 additional charges").default([]),
  }).default({}),
  amenityIds: z.array(id).max(100).default([]),
  legal: z.object({
    ownershipTypeId: id.optional(), documentationStatusId: id.optional(),
    reraNumber: optText(60), propertyIdentifier: optText(80), remarks: optText(1000),
  }).default({}),
  owner: z.object({
    ownerName: optText(100),
    ownerMobile: z.string().transform(normaliseMobile).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number")).optional(),
    ownerAuthorised: z.boolean().optional(),
  }).default({}),
  // LST-025..027 (CHG-013): optional property questions; which options fit which question is checked on the server against master data
  answers: z.array(z.object({ questionId: id, optionIds: z.array(id).min(1, "Choose an answer").max(10) })).max(100).default([]),
});
export type ListingInput = z.infer<typeof ListingInput>;
export type DetailKey = keyof ListingInput["details"];

/** Detail field code in the database → key in ListingInput.details. */
export const DETAIL_KEYS: Record<string, DetailKey> = {
  built_up_area: "builtUpArea", carpet_area: "carpetArea", super_built_up_area: "superBuiltUpArea", plot_area: "plotArea",
  bedrooms: "bedrooms", bathrooms: "bathrooms", balconies: "balconies", floor_no: "floorNo", total_floors: "totalFloors",
  age_years: "ageYears", facing_id: "facingId", covered_parking: "coveredParking", open_parking: "openParking",
  furnishing_id: "furnishingId", construction_status_id: "constructionStatusId",
  possession_date: "possessionDate", available_from: "availableFrom",
};
export const AREA_KEYS: DetailKey[] = ["builtUpArea", "carpetArea", "superBuiltUpArea", "plotArea"];

export const WIZARD_STEPS = [
  { key: "basic", title: "Basic information" },
  { key: "location", title: "Location" },
  { key: "details", title: "Property details" },
  { key: "pricing", title: "Pricing" },
  { key: "amenities", title: "Amenities" },
  { key: "media", title: "Images & documents" },
  { key: "review", title: "Review & publish" },
] as const;
export type StepKey = (typeof WIZARD_STEPS)[number]["key"];

/** Which wizard step a field path belongs to. */
export function stepOf(path: string): StepKey {
  if (path === "details.furnishingId" || path.startsWith("owner.")) return "basic";
  const top = path.split(".")[0];
  if (top === "amenityIds") return "amenities";
  if (top === "answers") return "details";
  if (top === "images" || top === "legal") return "media";
  return (["basic", "location", "details", "pricing"].includes(top) ? top : "review") as StepKey;
}

/** Rules for one property type, read from master data. */
export interface TypeRules {
  categoryId: number;
  purposeIds: number[];
  fields: { key: DetailKey; required: boolean }[];
}
export interface PublishContext {
  role: "seller" | "broker";
  purposeCode: "sale" | "rent" | "lease" | null;
  rules: TypeRules | null;              // null when no type chosen
  underConstructionId: number;
  imageCount: number;
  hasCover: boolean;
}
export interface FieldError { field: string; message: string; step: StepKey }

/** Removes detail and pricing values that do not apply to the chosen type and purpose (LST-005). */
export function keepApplicable(input: ListingInput, rules: TypeRules | null, purposeCode: PublishContext["purposeCode"]): ListingInput {
  const allowed = new Set(rules?.fields.map((f) => f.key) ?? []);
  const details = { ...input.details };
  for (const k of Object.keys(details) as DetailKey[]) if (k !== "areaUnitId" && !allowed.has(k)) delete details[k];
  if (!rules?.fields.some((f) => AREA_KEYS.includes(f.key))) delete details.areaUnitId;
  const p = { ...input.pricing };
  if (purposeCode !== "sale") delete p.salePrice;
  if (purposeCode === "sale") { delete p.monthlyRent; delete p.securityDeposit; delete p.maintenanceIncluded; }
  if (purposeCode !== "lease") { delete p.leasePeriodMonths; delete p.lockInMonths; }
  return { ...input, details, pricing: p };
}

/** Checks that hold even for drafts (LST-006, LST-007 lock-in). */
export function consistencyErrors(i: ListingInput): FieldError[] {
  const e: FieldError[] = [];
  const d = i.details;
  const add = (field: string, message: string) => e.push({ field, message, step: stepOf(field) });
  if (d.carpetArea && d.builtUpArea && d.carpetArea > d.builtUpArea) add("details.carpetArea", "Carpet area cannot be more than built-up area");
  if (d.builtUpArea && d.superBuiltUpArea && d.builtUpArea > d.superBuiltUpArea) add("details.builtUpArea", "Built-up area cannot be more than super built-up area");
  if (d.floorNo !== undefined && d.totalFloors !== undefined && d.floorNo > d.totalFloors) add("details.floorNo", "Floor cannot be above the total floors");
  const p = i.pricing;
  if (p.lockInMonths !== undefined && p.leasePeriodMonths !== undefined && p.lockInMonths > p.leasePeriodMonths) add("pricing.lockInMonths", "Lock-in cannot be longer than the lease period");
  if ((i.location.lat === undefined) !== (i.location.lng === undefined)) add("location.lat", "Place the pin on the map");
  return e;
}

const LABEL: Record<string, string> = {
  builtUpArea: "Built-up area", carpetArea: "Carpet area", superBuiltUpArea: "Super built-up area", plotArea: "Plot area",
  bedrooms: "Bedrooms", bathrooms: "Bathrooms", balconies: "Balconies", floorNo: "Floor number", totalFloors: "Total floors",
  ageYears: "Property age", facingId: "Facing", coveredParking: "Covered parking", openParking: "Open parking",
  furnishingId: "Furnishing", constructionStatusId: "Construction status", possessionDate: "Expected possession", availableFrom: "Available from",
};

/** Everything a listing needs before it can be Active (LST-013, LST-012, MNG-004). */
export function publishErrors(i: ListingInput, ctx: PublishContext): FieldError[] {
  const e: FieldError[] = [...consistencyErrors(i)];
  const add = (field: string, message: string) => e.push({ field, message, step: stepOf(field) });
  const b = i.basic;
  if (!b.title || b.title.length < 10) add("basic.title", "Add a title of at least 10 characters");
  if (!b.typeId || !ctx.rules) add("basic.typeId", "Choose the property type");
  if (!b.purposeId) add("basic.purposeId", "Choose whether it is for sale, rent or lease");
  else if (ctx.rules && !ctx.rules.purposeIds.includes(b.purposeId)) add("basic.purposeId", "This purpose is not available for the chosen property type");

  const l = i.location;
  if (!l.localityId) add("location.localityId", "Choose the locality");
  if (!l.address) add("location.address", "Enter the complete address");
  if (!l.pin) add("location.pin", "Enter the PIN code");
  if (l.lat === undefined || l.lng === undefined) add("location.lat", "Place the pin on the map");

  for (const f of ctx.rules?.fields ?? []) {
    if (!f.required) continue;
    if (f.key === "possessionDate") continue;
    if (i.details[f.key] === undefined) add(`details.${f.key}`, `${LABEL[f.key]} is required`);
  }
  if (ctx.rules?.fields.some((f) => AREA_KEYS.includes(f.key)) && !i.details.areaUnitId) add("details.areaUnitId", "Choose the area unit");
  if (i.details.constructionStatusId === ctx.underConstructionId && ctx.rules?.fields.some((f) => f.key === "possessionDate") && !i.details.possessionDate)
    add("details.possessionDate", "Expected possession is required for an under-construction property");

  const p = i.pricing;
  if (ctx.purposeCode === "sale" && !p.salePrice) add("pricing.salePrice", "Enter the expected price");
  if (ctx.purposeCode === "rent" || ctx.purposeCode === "lease") {
    if (!p.monthlyRent) add("pricing.monthlyRent", ctx.purposeCode === "rent" ? "Enter the monthly rent" : "Enter the monthly lease rent");
    if (p.securityDeposit === undefined) add("pricing.securityDeposit", "Enter the security deposit (0 if none)");
  }
  if (ctx.purposeCode === "lease" && !p.leasePeriodMonths) add("pricing.leasePeriodMonths", "Enter the lease period");

  if (ctx.imageCount < MIN_IMAGES) add("images", `Add at least ${MIN_IMAGES} photos`);
  else if (!ctx.hasCover) add("images", "Choose a cover photo");

  if (ctx.role === "broker") {
    if (!i.owner.ownerName) add("owner.ownerName", "Enter the property owner's name");
    if (!i.owner.ownerMobile) add("owner.ownerMobile", "Enter the property owner's mobile number");
    if (i.owner.ownerAuthorised !== true) add("owner.ownerAuthorised", "Confirm that the owner has authorised this listing");
  }
  return e;
}

// ---------------------------------------------------------------- limits and formatting
export const MIN_IMAGES = 3;
export const MAX_IMAGES = 30;
export const MAX_DOCUMENTS = 10;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp"];
export const DOCUMENT_MIME = ["application/pdf", "image/jpeg", "image/png"];

/** ₹42 lakh, ₹1.2 Cr, ₹14,000 (BR-006). */
export function formatINR(n: number | null | undefined, opts: { short?: boolean } = {}): string {
  if (n === null || n === undefined) return "—";
  const short = opts.short ?? true;
  const trim = (x: number) => (Math.round(x * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  if (short && n >= 10_000_000) return `₹${trim(n / 10_000_000)} Cr`;
  if (short && n >= 100_000) return `₹${trim(n / 100_000)} lakh`;
  return `₹${n.toLocaleString("en-IN")}`;
}

/** Price per area unit for sale listings (LST-007). */
export function pricePerUnit(price: number | undefined, areaValue: number | undefined): number | null {
  if (!price || !areaValue) return null;
  return Math.round(price / areaValue);
}
