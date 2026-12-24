import type { TypeRules } from "@re/shared";
import { DETAIL_KEYS } from "@re/shared";
import type { Sql } from "./db.js";

/** Master data in one object (BR-002). Cached briefly; it changes only through migrations. */
export interface Meta {
  categories: { id: number; code: string; name: string }[];
  types: { id: number; code: string; name: string; categoryId: number; purposeIds: number[]; fields: { key: string; label: string; inputKind: string; helpText: string | null; required: boolean }[] }[];
  purposes: { id: number; code: string; name: string }[];
  statuses: { id: number; code: string; name: string }[];
  furnishing: { id: number; code: string; name: string }[];
  facings: { id: number; code: string; name: string }[];
  constructionStatuses: { id: number; code: string; name: string }[];
  ownershipTypes: { id: number; code: string; name: string }[];
  documentationStatuses: { id: number; code: string; name: string }[];
  documentTypes: { id: number; code: string; name: string }[];
  chargeFrequencies: { id: number; code: string; name: string }[];
  areaUnits: { id: number; code: string; name: string; shortName: string; sqFtFactor: number }[];
  amenityGroups: { id: number; code: string; name: string; amenities: { id: number; code: string; name: string; icon: string | null; categoryIds: number[] }[] }[];
  countries: { id: number; code: string; name: string }[];
  /** LST-026 (CHG-013): optional property questions by group, in order. */
  questionSections: { id: number; code: string; name: string; questions: Question[] }[];
  stats: { cities: number; localities: number; propertyTypes: number };
}

export interface Question {
  id: number; code: string; text: string; multiple: boolean; categoryIds: number[];
  options: { id: number; code: string; label: string; isNone: boolean }[];
}

let cache: { at: number; meta: Meta } | null = null;
export function clearMetaCache() { cache = null; }

export async function loadMeta(sql: Sql): Promise<Meta> {
  if (cache && Date.now() - cache.at < 60_000) return cache.meta;
  const simple = (t: string) => sql.unsafe(`select id, code, name from ${t} where is_active order by sort_order, id`) as unknown as Promise<{ id: number; code: string; name: string }[]>;
  const [categories, purposes, statuses, furnishing, facings, constructionStatuses, ownershipTypes, documentationStatuses, documentTypes, chargeFrequencies] =
    await Promise.all(["property_categories", "listing_purposes", "listing_statuses", "furnishing_types", "facing_directions",
      "construction_statuses", "ownership_types", "documentation_statuses", "document_types", "charge_frequencies"].map(simple));
  const types = await sql`select id, code, name, category_id from property_types where is_active order by sort_order, id`;
  const tp = await sql`select type_id, purpose_id from property_type_purposes`;
  const tf = await sql`select ptf.type_id, ptf.is_required, f.code, f.label, f.input_kind, f.help_text
                       from property_type_fields ptf join detail_fields f on f.id = ptf.field_id order by f.sort_order`;
  const units = await sql`select id, code, name, short_name, sq_ft_factor::float8 as sq_ft_factor from area_units where is_active order by sort_order`;
  const groups = await sql`select id, code, name from amenity_groups where is_active order by sort_order`;
  const amen = await sql`select a.id, a.code, a.name, a.icon, a.group_id,
      coalesce(array_agg(ac.category_id) filter (where ac.category_id is not null), '{}') as category_ids
    from amenities a left join amenity_categories ac on ac.amenity_id = a.id where a.is_active group by a.id order by a.sort_order`;
  const countries = await sql`select id, code, name from countries where is_active order by name`;
  const qSections = await sql`select id, code, name from property_question_sections where is_active order by sort_order, id`;
  const qs = await sql`select q.id, q.section_id, q.code, q.text, q.is_multiple,
      coalesce(array_agg(qc.category_id) filter (where qc.category_id is not null), '{}') as category_ids
    from property_questions q left join property_question_categories qc on qc.question_id = q.id
    where q.is_active group by q.id order by q.sort_order, q.id`;
  const qOptions = await sql`select id, question_id, code, label, is_none from property_question_options order by sort_order, id`;
  const [stats] = await sql`select (select count(*)::int from cities where is_active) as cities,
    (select count(*)::int from localities where is_active) as localities,
    (select count(*)::int from property_types where is_active) as property_types`;
  const meta: Meta = {
    categories, purposes, statuses, furnishing, facings, constructionStatuses, ownershipTypes, documentationStatuses, documentTypes, chargeFrequencies,
    types: types.map((t) => ({
      id: t.id, code: t.code, name: t.name, categoryId: t.categoryId,
      purposeIds: tp.filter((x) => x.typeId === t.id).map((x) => x.purposeId),
      fields: tf.filter((x) => x.typeId === t.id).map((x) => ({ key: DETAIL_KEYS[x.code], label: x.label, inputKind: x.inputKind, helpText: x.helpText, required: x.isRequired })),
    })),
    areaUnits: units as unknown as Meta["areaUnits"],
    amenityGroups: groups.map((g) => ({
      id: g.id, code: g.code, name: g.name,
      amenities: amen.filter((a) => a.groupId === g.id).map((a) => ({ id: a.id, code: a.code, name: a.name, icon: a.icon, categoryIds: (a.categoryIds as number[]).map(Number) })),
    })),
    countries: countries as unknown as Meta["countries"],
    questionSections: qSections.map((g) => ({
      id: g.id, code: g.code, name: g.name,
      questions: qs.filter((q) => q.sectionId === g.id).map((q) => ({
        id: q.id, code: q.code, text: q.text, multiple: q.isMultiple, categoryIds: (q.categoryIds as number[]).map(Number),
        options: qOptions.filter((o) => o.questionId === q.id).map((o) => ({ id: o.id, code: o.code, label: o.label, isNone: o.isNone })),
      })),
    })),
    stats: stats as unknown as Meta["stats"],
  };
  cache = { at: Date.now(), meta };
  return meta;
}

export function rulesFor(meta: Meta, typeId: number | undefined): TypeRules | null {
  const t = meta.types.find((x) => x.id === typeId);
  return t ? { categoryId: t.categoryId, purposeIds: t.purposeIds, fields: t.fields.map((f) => ({ key: f.key as TypeRules["fields"][number]["key"], required: f.required })) } : null;
}
export const idOf = (list: { id: number; code: string }[], code: string) => list.find((x) => x.code === code)!.id;
export const codeOf = (list: { id: number; code: string }[], id: number | null | undefined) => list.find((x) => x.id === id)?.code ?? null;
