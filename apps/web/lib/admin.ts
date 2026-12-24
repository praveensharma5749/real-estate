/** ADM-011: an account as the admin sees it. */
export interface Account {
  id: number; role: "seller" | "broker"; fullName: string; email: string | null; mobile: string; createdAt: string;
  agencyName: string | null; businessAddress: string | null; cityName: string | null; businessPhone: string | null; businessEmail: string | null; reraAgentNumber: string | null;
  listingCount: number;
}
