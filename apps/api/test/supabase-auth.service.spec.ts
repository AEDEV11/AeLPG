import { UnauthorizedException } from "@nestjs/common";
import type { User } from "@supabase/supabase-js";
import { authenticatedIdentityFromProviderClaims } from "../src/auth/supabase-auth.service.js";

const expectedIssuer = "http://127.0.0.1:54421/auth/v1";
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "verified@example.test",
  email_confirmed_at: "2026-11-29T00:00:00.000Z",
  user_metadata: { first_name: "Verified" },
} as User;
const validClaims = {
  iss: expectedIssuer,
  aud: "authenticated",
  sub: user.id,
  exp: 1_800_000_000,
  aal: "aal2",
};

describe("verified Supabase identity claims", () => {
  it("accepts an unexpired identity from the expected issuer and audience", () => {
    const identity = authenticatedIdentityFromProviderClaims(
      validClaims,
      user,
      "provider-verified-token",
      expectedIssuer,
      1_700_000_000_000,
    );
    expect(identity).toMatchObject({
      userId: user.id,
      email: user.email,
      emailVerified: true,
      aal: "aal2",
    });
  });

  it.each([
    ["issuer", { iss: "https://untrusted.example/auth/v1" }],
    ["audience", { aud: "anon" }],
    ["expiration", { exp: 1_600_000_000 }],
    ["subject", { sub: "not-a-uuid" }],
  ])("rejects claims with an invalid %s", (_claim, override) => {
    expect(() =>
      authenticatedIdentityFromProviderClaims(
        { ...validClaims, ...override },
        user,
        "provider-verified-token",
        expectedIssuer,
        1_700_000_000_000,
      ),
    ).toThrow(UnauthorizedException);
  });
});
