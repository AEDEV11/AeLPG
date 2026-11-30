import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";

export class AuthenticatedApiError extends Error {
  constructor(readonly statusCode: number) {
    super(`Account request failed (${statusCode}).`);
    this.name = "AuthenticatedApiError";
  }
}

export async function requestAuthenticatedApi(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims) redirect("/sign-in");

  // getClaims verifies the session before getSession is used to retrieve a bearer token.
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) redirect("/sign-in");

  const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(new URL(`/api/v1${path}`, baseUrl), {
    ...init,
    cache: "no-store",
    headers,
  });
  if (response.status === 401) redirect("/sign-in");
  return response;
}

export async function fetchAuthenticatedApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await requestAuthenticatedApi(path, init);
  if (!response.ok) throw new AuthenticatedApiError(response.status);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function proxyAuthenticatedApiContent(path: string): Promise<Response> {
  const upstream = await requestAuthenticatedApi(path, {
    headers: { Accept: "application/pdf, image/jpeg, image/png" },
  });
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (!upstream.ok) return new Response(null, { status: upstream.status, headers });

  const contentType = upstream.headers.get("Content-Type");
  if (!contentType || !["application/pdf", "image/jpeg", "image/png"].includes(contentType)) {
    return new Response(null, { status: 502, headers });
  }
  headers.set("Content-Type", contentType);
  const disposition = upstream.headers.get("Content-Disposition");
  if (disposition) headers.set("Content-Disposition", disposition);
  return new Response(upstream.body, { status: upstream.status, headers });
}
