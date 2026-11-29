import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "../proxy";

const mocks = vi.hoisted(() => ({ getClaims: vi.fn() }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getClaims: mocks.getClaims } }),
}));

describe("session-aware route proxy", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54421");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
    mocks.getClaims.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("redirects protected account routes without verified claims", async () => {
    mocks.getClaims.mockResolvedValueOnce({ data: { claims: null }, error: null });
    const response = await proxy(new NextRequest("http://localhost/account/settings"));
    const location = new URL(response.headers.get("location")!);

    expect(response.status).toBe(307);
    expect(location.pathname).toBe("/sign-in");
    expect(location.searchParams.get("next")).toBe("/account/settings");
  });

  it("redirects signed-in users away from auth pages and rejects open redirects", async () => {
    mocks.getClaims.mockResolvedValueOnce({
      data: { claims: { sub: "verified-user" } },
      error: null,
    });
    const response = await proxy(
      new NextRequest("http://localhost/sign-up?next=https%3A%2F%2Fevil.example"),
    );
    const location = new URL(response.headers.get("location")!);

    expect(response.status).toBe(307);
    expect(location.pathname).toBe("/account");
  });
});
