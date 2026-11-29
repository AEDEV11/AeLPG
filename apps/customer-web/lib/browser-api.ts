"use client";

import { getSupabaseBrowserClient } from "./supabase/client";

export async function requestAuthenticatedApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) throw new Error("Authentication is not configured.");
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (sessionError || !token) throw new Error("Your session has expired. Please sign in again.");

  const response = await fetch(
    new URL(`/api/v1${path}`, process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"),
    {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    },
  );
  if (response.status === 401) {
    await supabase.auth.signOut({ scope: "local" });
    throw new Error("Your session has expired. Please sign in again.");
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = Array.isArray(body?.message) ? body.message.join(" ") : body?.message;
    throw new Error(message || "The request could not be completed.");
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
