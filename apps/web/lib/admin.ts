/** ADM-005 / ADM-011: an account as the admin sees it. */
export type Approval = "pending" | "approved" | "rejected";
export interface Account {
  id: number; role: "seller" | "broker"; fullName: string; email: string | null; mobile: string; createdAt: string; approvalStatus: Approval; approvalReason: string | null;
  agencyName: string | null; businessAddress: string | null; cityName: string | null; businessPhone: string | null; businessEmail: string | null; reraAgentNumber: string | null;
  listingCount: number;
  history: { action: "approved" | "rejected"; reason: string | null; createdAt: string; adminUsername: string }[];
}
export const APPROVAL: Record<Approval, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-orange-50 text-orange-800" },
  approved: { label: "Approved", cls: "bg-emerald-50 text-emerald-800" },
  rejected: { label: "Not approved", cls: "bg-red-50 text-red-700" },
};
