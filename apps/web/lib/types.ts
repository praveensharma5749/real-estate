import type { ListingInput, FieldError } from "@re/shared";

export interface User { id: number; role: "seller" | "broker"; fullName: string; email: string | null; mobile: string; createdAt: string; approvalStatus: "pending" | "approved" | "rejected"; approvalReason: string | null }
export interface Option { id: number; code: string; name: string }
export interface Meta {
  categories: Option[];
  types: (Option & { categoryId: number; purposeIds: number[]; fields: { key: string; label: string; inputKind: "area" | "integer" | "select" | "date"; helpText: string | null; required: boolean }[] })[];
  purposes: Option[]; statuses: Option[]; furnishing: Option[]; facings: Option[]; constructionStatuses: Option[];
  ownershipTypes: Option[]; documentationStatuses: Option[]; documentTypes: Option[]; chargeFrequencies: Option[];
  areaUnits: (Option & { shortName: string; sqFtFactor: number })[];
  amenityGroups: (Option & { amenities: (Option & { icon: string | null; categoryIds: number[] })[] })[];
  countries: Option[];
  questionSections: (Option & { questions: Question[] })[];   // LST-026
  stats: { cities: number; localities: number; propertyTypes: number };
}
export interface Question {
  id: number; code: string; text: string; multiple: boolean; categoryIds: number[];
  options: { id: number; code: string; label: string; isNone: boolean }[];
}
export type Status = "draft" | "active" | "inactive" | "sold" | "rented" | "in_review" | "changes_needed";
export interface Card {
  id: number; ref: string; title: string | null; status: Status; purpose: "sale" | "rent" | "lease" | null;
  typeName: string | null; category: string | null; localityName: string | null; cityName: string | null;
  price: number | null; bedrooms: number | null; area: number | null; areaUnit: string | null;
  coverImageId: number | null; imageCount: number; publishedAt: string | null; createdAt: string; updatedAt: string;
  reviewReasons: string[] | null;   // MNG-006: latest reasons while In review / Changes needed
  possibleDuplicate: boolean;        // LST-024 / ADM-007: tagged until the admin clears it
}
export type AiStatus = "pending" | "clear" | "flagged" | "error";
export interface ListingImage { id: number; width: number; height: number; isCover: boolean; sortOrder: number; aiStatus: AiStatus; aiReason: string | null }
export interface ListingVideo { id: number; status: "processing" | "ready" | "failed"; durationSec: number | null; aiStatus: AiStatus; aiReason: string | null; error: string | null }
export interface Review { reasons: string[]; note: string | null; at: string }
/** LST-024 (D7): own listings show reference and values; other users' listings only Same / Different. */
export interface CompareRow { label: string; same: boolean; this?: string; other?: string }
export type Comparison =
  | { own: true; id: number; ref: string; title: string | null; rows: CompareRow[] }
  | { own: false; rows: CompareRow[] };
export interface NeedsReview { reasons: string[]; ownDuplicate: boolean; duplicates: Comparison[] }
export interface ListingDocument { id: number; documentTypeId: number; typeName: string; originalName: string; mime: string; bytes: number; createdAt: string }
export interface ListingDetail {
  id: number; ref: string; status: Status; possibleDuplicate: boolean; publishedAt: string | null; createdAt: string; updatedAt: string;
  data: ListingInput;
  place: { localityName: string; cityId: number; cityName: string; stateId: number; stateName: string; countryId: number; countryName: string } | null;
  images: ListingImage[]; video: ListingVideo | null; documents: ListingDocument[]; publishErrors: FieldError[]; review: Review | null;
}
