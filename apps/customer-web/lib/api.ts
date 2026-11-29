import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";

export class AuthenticatedApiError extends Error {
  constructor(readonly statusCode: number) {
    super(`Account request failed (${statusCode}).`);
    this.name = "AuthenticatedApiError";
  }
}

export async function fetchAuthenticatedApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims) redirect("/sign-in");

  // getClaims verifies the session before getSession is used to retrieve a bearer token.
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) redirect("/sign-in");

  const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  const response = await fetch(new URL(`/api/v1${path}`, baseUrl), {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (response.status === 401) redirect("/sign-in");
  if (!response.ok) throw new AuthenticatedApiError(response.status);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
