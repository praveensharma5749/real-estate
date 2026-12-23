import { AREA_KEYS, consistencyErrors, keepApplicable, publishErrors, type FieldError, type ListingInput } from "@re/shared";
import type { Sql } from "./db.js";
import { codeOf, idOf, loadMeta, rulesFor, type Meta } from "./meta.js";

export class FieldErrors extends Error {
  constructor(public errors: { field: string; message: string; step?: string }[]) { super("validation"); }
}
type Tx = Sql;

const factor = (meta: Meta, unitId: number | undefined) => meta.areaUnits.find((u) => u.id === unitId)?.sqFtFactor ?? 1;
const round4 = (n: number) => Math.round(n * 10000) / 10000;
const MAX_SQ_FT = 9_999_999_999;   // numeric(12,2) column limit
const dropNulls = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as Partial<T>;

/** Checks ids against master data, drops what does not apply, and enforces draft-level rules (LST-005/006/008/015). */
export async function prepare(sql: Sql, meta: Meta, raw: ListingInput, role: "seller" | "broker"): Promise<ListingInput> {
  const errs: FieldError[] = [];
  const bad = (field: string, message = "Choose a valid option") => errs.push({ field, message, step: "review" as const });
  const has = (list: { id: number }[], id: number | undefined) => id === undefined || list.some((x) => x.id === id);
  const b = { ...raw.basic };
  const type = meta.types.find((t) => t.id === b.typeId);
  if (b.typeId !== undefined && !type) bad("basic.typeId");
  if (type) b.categoryId = type.categoryId;
  if (!has(meta.categories, b.categoryId)) bad("basic.categoryId");
  if (!has(meta.purposes, b.purposeId)) bad("basic.purposeId");
  else if (type && b.purposeId !== undefined && !type.purposeIds.includes(b.purposeId))
    bad("basic.purposeId", "This purpose is not available for the chosen property type");

  const rules = rulesFor(meta, b.typeId);
  const purposeCode = codeOf(meta.purposes, b.purposeId) as "sale" | "rent" | "lease" | null;
  const input = keepApplicable({ ...raw, basic: b }, rules, purposeCode);

  const dt = input.details;
  if (!has(meta.areaUnits, dt.areaUnitId)) bad("details.areaUnitId");
  if (!has(meta.facings, dt.facingId)) bad("details.facingId");
  if (!has(meta.furnishing, dt.furnishingId)) bad("details.furnishingId");
  if (!has(meta.constructionStatuses, dt.constructionStatusId)) bad("details.constructionStatusId");
  if (!has(meta.ownershipTypes, input.legal.ownershipTypeId)) bad("legal.ownershipTypeId");
  if (!has(meta.documentationStatuses, input.legal.documentationStatusId)) bad("legal.documentationStatusId");
  input.pricing.charges.forEach((ch, i) => { if (!has(meta.chargeFrequencies, ch.frequencyId)) bad(`pricing.charges.${i}.frequencyId`); });
  if (input.location.localityId !== undefined &&
      !(await sql`select 1 from localities where id = ${input.location.localityId} and is_active`).length) bad("location.localityId");

  // LST-008: keep only amenities that exist and apply to the category
  const all = meta.amenityGroups.flatMap((g) => g.amenities);
  input.amenityIds = [...new Set(input.amenityIds)].filter((id) => {
    const a = all.find((x) => x.id === id);
    return a && (!b.categoryId || a.categoryIds.includes(b.categoryId));
  });
  if (role !== "broker") input.owner = {};                  // LST-012: owner details are for broker listings only

  const f = factor(meta, dt.areaUnitId);
  for (const k of AREA_KEYS) { const v = dt[k] as number | undefined; if (v !== undefined && v * f > MAX_SQ_FT) bad(`details.${k}`, "This area is too large"); }
  const all2 = [...errs, ...consistencyErrors(input)];
  if (all2.length) throw new FieldErrors(all2);
  return input;
}

export async function save(tx: Tx, meta: Meta, id: number, i: ListingInput) {
  const b = i.basic, l = i.location, dt = i.details, p = i.pricing, g = i.legal, o = i.owner;
  await tx`update listings set title = ${b.title ?? null}, description = ${b.description ?? null}, category_id = ${b.categoryId ?? null},
    type_id = ${b.typeId ?? null}, purpose_id = ${b.purposeId ?? null} where id = ${id}`;
  const point = l.lat !== undefined && l.lng !== undefined ? `SRID=4326;POINT(${l.lng} ${l.lat})` : null;
  await tx`insert into listing_locations (listing_id, locality_id, sub_locality, address, landmark, pin, location)
    values (${id}, ${l.localityId ?? null}, ${l.subLocality ?? null}, ${l.address ?? null}, ${l.landmark ?? null}, ${l.pin ?? null}, ${point}::geography)
    on conflict (listing_id) do update set locality_id = excluded.locality_id, sub_locality = excluded.sub_locality, address = excluded.address,
      landmark = excluded.landmark, pin = excluded.pin, location = excluded.location`;
  const f = factor(meta, dt.areaUnitId);
  const sq = (v: number | undefined) => (v === undefined ? null : round4(v * f));
  await tx`insert into listing_specifications (listing_id, area_unit_id, built_up_area, carpet_area, super_built_up_area, plot_area,
      bedrooms, bathrooms, balconies, floor_no, total_floors, age_years, facing_id, covered_parking, open_parking, furnishing_id,
      construction_status_id, possession_date, available_from)
    values (${id}, ${dt.areaUnitId ?? null}, ${sq(dt.builtUpArea)}, ${sq(dt.carpetArea)}, ${sq(dt.superBuiltUpArea)}, ${sq(dt.plotArea)},
      ${dt.bedrooms ?? null}, ${dt.bathrooms ?? null}, ${dt.balconies ?? null}, ${dt.floorNo ?? null}, ${dt.totalFloors ?? null}, ${dt.ageYears ?? null},
      ${dt.facingId ?? null}, ${dt.coveredParking ?? null}, ${dt.openParking ?? null}, ${dt.furnishingId ?? null},
      ${dt.constructionStatusId ?? null}, ${dt.possessionDate ?? null}, ${dt.availableFrom ?? null})
    on conflict (listing_id) do update set area_unit_id = excluded.area_unit_id, built_up_area = excluded.built_up_area,
      carpet_area = excluded.carpet_area, super_built_up_area = excluded.super_built_up_area, plot_area = excluded.plot_area,
      bedrooms = excluded.bedrooms, bathrooms = excluded.bathrooms, balconies = excluded.balconies, floor_no = excluded.floor_no,
      total_floors = excluded.total_floors, age_years = excluded.age_years, facing_id = excluded.facing_id,
      covered_parking = excluded.covered_parking, open_parking = excluded.open_parking, furnishing_id = excluded.furnishing_id,
      construction_status_id = excluded.construction_status_id, possession_date = excluded.possession_date, available_from = excluded.available_from`;
  await tx`insert into listing_pricing (listing_id, sale_price, monthly_rent, security_deposit, maintenance_monthly, maintenance_included,
      lease_period_months, lock_in_months, negotiable)
    values (${id}, ${p.salePrice ?? null}, ${p.monthlyRent ?? null}, ${p.securityDeposit ?? null}, ${p.maintenanceMonthly ?? null},
      ${p.maintenanceIncluded ?? false}, ${p.leasePeriodMonths ?? null}, ${p.lockInMonths ?? null}, ${p.negotiable ?? null})
    on conflict (listing_id) do update set sale_price = excluded.sale_price, monthly_rent = excluded.monthly_rent,
      security_deposit = excluded.security_deposit, maintenance_monthly = excluded.maintenance_monthly,
      maintenance_included = excluded.maintenance_included, lease_period_months = excluded.lease_period_months,
      lock_in_months = excluded.lock_in_months, negotiable = excluded.negotiable`;
  await tx`delete from listing_charges where listing_id = ${id}`;
  for (const ch of p.charges) await tx`insert into listing_charges (listing_id, name, amount, frequency_id) values (${id}, ${ch.name}, ${ch.amount}, ${ch.frequencyId})`;
  await tx`delete from listing_amenities where listing_id = ${id}`;
  for (const a of i.amenityIds) await tx`insert into listing_amenities (listing_id, amenity_id) values (${id}, ${a})`;
  await tx`insert into listing_legal (listing_id, ownership_type_id, documentation_status_id, rera_number, property_identifier, remarks)
    values (${id}, ${g.ownershipTypeId ?? null}, ${g.documentationStatusId ?? null}, ${g.reraNumber ?? null}, ${g.propertyIdentifier ?? null}, ${g.remarks ?? null})
    on conflict (listing_id) do update set ownership_type_id = excluded.ownership_type_id, documentation_status_id = excluded.documentation_status_id,
      rera_number = excluded.rera_number, property_identifier = excluded.property_identifier, remarks = excluded.remarks`;
  if (o.ownerName || o.ownerMobile || o.ownerAuthorised)
    await tx`insert into listing_owner_details (listing_id, owner_name, owner_mobile, owner_authorised)
      values (${id}, ${o.ownerName ?? null}, ${o.ownerMobile ?? null}, ${o.ownerAuthorised ?? false})
      on conflict (listing_id) do update set owner_name = excluded.owner_name, owner_mobile = excluded.owner_mobile, owner_authorised = excluded.owner_authorised`;
  else await tx`delete from listing_owner_details where listing_id = ${id}`;
}

/** The listing as the form's input shape, areas in the unit the user chose. */
export async function load(sql: Sql, meta: Meta, id: number): Promise<ListingInput> {
  const [r] = await sql`select l.title, l.description, l.category_id, l.type_id, l.purpose_id,
      lo.locality_id, lo.sub_locality, lo.address, lo.landmark, lo.pin,
      st_y(lo.location::geometry) as lat, st_x(lo.location::geometry) as lng,
      s.area_unit_id, s.built_up_area::float8, s.carpet_area::float8, s.super_built_up_area::float8, s.plot_area::float8,
      s.bedrooms, s.bathrooms, s.balconies, s.floor_no, s.total_floors, s.age_years, s.facing_id, s.covered_parking, s.open_parking,
      s.furnishing_id, s.construction_status_id, to_char(s.possession_date, 'YYYY-MM-DD') as possession_date,
      to_char(s.available_from, 'YYYY-MM-DD') as available_from,
      p.sale_price, p.monthly_rent, p.security_deposit, p.maintenance_monthly, p.maintenance_included,
      p.lease_period_months, p.lock_in_months, p.negotiable,
      g.ownership_type_id, g.documentation_status_id, g.rera_number, g.property_identifier, g.remarks,
      o.owner_name, o.owner_mobile, o.owner_authorised
    from listings l
      left join listing_locations lo on lo.listing_id = l.id left join listing_specifications s on s.listing_id = l.id
      left join listing_pricing p on p.listing_id = l.id left join listing_legal g on g.listing_id = l.id
      left join listing_owner_details o on o.listing_id = l.id
    where l.id = ${id}`;
  const charges = await sql`select name, amount, frequency_id from listing_charges where listing_id = ${id} order by id`;
  const amen = await sql`select amenity_id from listing_amenities where listing_id = ${id} order by amenity_id`;
  const f = factor(meta, r.areaUnitId ?? undefined);
  const area = (v: number | null) => (v === null ? null : round4(v / f));
  return {
    basic: dropNulls({ title: r.title, description: r.description, categoryId: r.categoryId, typeId: r.typeId, purposeId: r.purposeId }),
    location: dropNulls({ localityId: r.localityId, subLocality: r.subLocality, address: r.address, landmark: r.landmark, pin: r.pin, lat: r.lat, lng: r.lng }),
    details: dropNulls({
      areaUnitId: r.areaUnitId, builtUpArea: area(r.builtUpArea), carpetArea: area(r.carpetArea), superBuiltUpArea: area(r.superBuiltUpArea), plotArea: area(r.plotArea),
      bedrooms: r.bedrooms, bathrooms: r.bathrooms, balconies: r.balconies, floorNo: r.floorNo, totalFloors: r.totalFloors, ageYears: r.ageYears,
      facingId: r.facingId, coveredParking: r.coveredParking, openParking: r.openParking, furnishingId: r.furnishingId,
      constructionStatusId: r.constructionStatusId, possessionDate: r.possessionDate, availableFrom: r.availableFrom,
    }),
    pricing: {
      ...dropNulls({ salePrice: r.salePrice, monthlyRent: r.monthlyRent, securityDeposit: r.securityDeposit, maintenanceMonthly: r.maintenanceMonthly,
        maintenanceIncluded: r.maintenanceIncluded || null, leasePeriodMonths: r.leasePeriodMonths, lockInMonths: r.lockInMonths, negotiable: r.negotiable }),
      charges: charges.map((c) => ({ name: c.name, amount: c.amount, frequencyId: c.frequencyId })),
    },
    amenityIds: amen.map((a) => a.amenityId),
    legal: dropNulls({ ownershipTypeId: r.ownershipTypeId, documentationStatusId: r.documentationStatusId, reraNumber: r.reraNumber, propertyIdentifier: r.propertyIdentifier, remarks: r.remarks }),
    owner: dropNulls({ ownerName: r.ownerName, ownerMobile: r.ownerMobile, ownerAuthorised: r.ownerAuthorised || null }),
  } as ListingInput;
}

export async function checkPublish(sql: Sql, meta: Meta, id: number, input: ListingInput, role: "seller" | "broker") {
  const [img] = await sql`select count(*)::int as n, bool_or(is_cover) as cover from listing_images where listing_id = ${id}`;
  return publishErrors(input, {
    role, rules: rulesFor(meta, input.basic.typeId),
    purposeCode: codeOf(meta.purposes, input.basic.purposeId) as "sale" | "rent" | "lease" | null,
    underConstructionId: idOf(meta.constructionStatuses, "under_construction"),
    imageCount: img.n, hasCover: img.cover === true,
  });
}

/** One row per listing for cards and tables. */
export const CARD = (sql: Sql) => sql`
  l.id, l.ref, l.title, st.code as status, pu.code as purpose, pt.name as type_name, pc.code as category,
  loc.name as locality_name, ci.name as city_name,
  coalesce(p.sale_price, p.monthly_rent) as price, s.bedrooms,
  (coalesce(s.built_up_area, s.plot_area) / coalesce(au.sq_ft_factor, 1))::float8 as area, au.short_name as area_unit,
  (select i.id from listing_images i where i.listing_id = l.id order by i.is_cover desc, i.sort_order, i.id limit 1) as cover_image_id,
  (select count(*)::int from listing_images i where i.listing_id = l.id) as image_count,
  (select r.reasons from listing_reviews r where r.listing_id = l.id
     and r.action = case st.code when 'in_review' then 'submitted' when 'changes_needed' then 'rejected' end
     order by r.id desc limit 1) as review_reasons,
  l.possible_duplicate, l.published_at, l.created_at, l.updated_at`;
export const CARD_FROM = (sql: Sql) => sql`listings l
  join listing_statuses st on st.id = l.status_id
  left join listing_purposes pu on pu.id = l.purpose_id
  left join property_types pt on pt.id = l.type_id
  left join property_categories pc on pc.id = l.category_id
  left join listing_locations lo on lo.listing_id = l.id
  left join localities loc on loc.id = lo.locality_id
  left join cities ci on ci.id = loc.city_id
  left join listing_pricing p on p.listing_id = l.id
  left join listing_specifications s on s.listing_id = l.id
  left join area_units au on au.id = s.area_unit_id`;

export { loadMeta, AREA_KEYS };
