"use client";
import { createContext, useContext } from "react";
import { Identity, allowed } from "@/lib/policy";
export const Session = createContext<Identity | null>(null);
export function useUser() {
  const u = useContext(Session)!;
  return { ...u, can: (k: string) => allowed(u, k) };
}
export async function auth(action: string, params: object = {}) {
  const r = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...params, action }),
  });
  const v = await r.json();
  if (!r.ok) {
    if (r.status === 401 && action !== "login") location.replace("/login");
    throw Error(v.error);
  }
  return v;
}
