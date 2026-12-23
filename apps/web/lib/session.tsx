"use client";
import { createContext, useContext } from "react";
import type { User } from "./types";

export const SessionCtx = createContext<{ user: User; setUser: (u: User) => void } | null>(null);
export function useSession() {
  const s = useContext(SessionCtx);
  if (!s) throw new Error("useSession outside the app shell");
  return s;
}
/** AUTH-011: only an approved account can add or change listings. */
export const useCanEdit = () => useSession().user.approvalStatus === "approved";
