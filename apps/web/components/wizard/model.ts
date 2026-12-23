import { ListingInput, MIN_IMAGES, keepApplicable, publishErrors, stepOf, type FieldError, type StepKey, type TypeRules } from "@re/shared";
import type { ListingImage, Meta } from "@/lib/types";

export type Draft = ListingInput;
export const emptyDraft = (): Draft => ListingInput.parse({});

export function rulesOf(meta: Meta, typeId?: number): TypeRules | null {
  const t = meta.types.find((x) => x.id === typeId);
  return t ? { categoryId: t.categoryId, purposeIds: t.purposeIds, fields: t.fields.map((f) => ({ key: f.key as TypeRules["fields"][number]["key"], required: f.required })) } : null;
}
export const purposeCode = (meta: Meta, id?: number) => (meta.purposes.find((p) => p.id === id)?.code ?? null) as "sale" | "rent" | "lease" | null;

/** Format errors (zod) plus everything still missing for publishing, each with its step. */
export function allErrors(meta: Meta, d: Draft, role: "seller" | "broker", images: ListingImage[]): FieldError[] {
  const parsed = ListingInput.safeParse(applicable(meta, d));
  const fmt: FieldError[] = parsed.success ? [] : parsed.error.issues.map((i) => {
    const field = i.path.join(".");
    return { field, message: i.message, step: stepOf(field) };
  });
  const rules = rulesOf(meta, d.basic.typeId);
  const pc = purposeCode(meta, d.basic.purposeId);
  const pub = publishErrors(keepApplicable(parsed.success ? parsed.data : d, rules, pc), {
    role, purposeCode: pc, rules,
    underConstructionId: meta.constructionStatuses.find((c) => c.code === "under_construction")!.id,
    imageCount: images.length, hasCover: images.some((i) => i.isCover),
  });
  const seen = new Set<string>();
  return [...fmt, ...pub].filter((e) => (seen.has(e.field) ? false : (seen.add(e.field), true)));
}

/** The draft without values hidden by the chosen type or purpose (they are not saved). */
export const applicable = (meta: Meta, d: Draft): Draft => keepApplicable(d, rulesOf(meta, d.basic.typeId), purposeCode(meta, d.basic.purposeId));

export const errorsFor = (errs: FieldError[], step: StepKey) => errs.filter((e) => e.step === step);
export const byField = (errs: { field: string; message: string }[]) => Object.fromEntries(errs.map((e) => [e.field, e.message]));
export { MIN_IMAGES };
