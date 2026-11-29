import { Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { environmentSchema } from "@aelpg/validation";
import type { AuthenticatedIdentity } from "./auth.types.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function authenticatedIdentityFromProviderClaims(
  claims: Record<string, unknown>,
  user: User,
  accessToken: string,
  expectedIssuer: string,
  now = Date.now(),
): AuthenticatedIdentity {
  const audience = claims.aud;
  const audienceValid =
    audience === "authenticated" || (Array.isArray(audience) && audience.includes("authenticated"));
  const expiration = typeof claims.exp === "number" ? claims.exp : 0;
  const subject = typeof claims.sub === "string" ? claims.sub : "";
  if (
    claims.iss !== expectedIssuer ||
    !audienceValid ||
    expiration <= Math.floor(now / 1000) ||
    !UUID_PATTERN.test(subject) ||
    subject !== user.id ||
    !user.email
  ) {
    throw new UnauthorizedException("The access token is invalid or expired.");
  }
  return {
    userId: user.id,
    email: user.email,
    emailConfirmedAt: user.email_confirmed_at ?? null,
    emailVerified: Boolean(user.email_confirmed_at),
    aal: claims.aal === "aal1" || claims.aal === "aal2" ? claims.aal : null,
    accessToken,
    userMetadata: user.user_metadata ?? {},
  };
}

@Injectable()
export class SupabaseAuthService {
  private readonly environment = environmentSchema.parse(process.env);
  private clientValue: SupabaseClient | undefined;

  private get client(): SupabaseClient {
    if (!this.environment.SUPABASE_SECRET_KEY) {
      throw new ServiceUnavailableException("Authentication is temporarily unavailable.");
    }
    this.clientValue ??= createClient(
      this.environment.SUPABASE_URL,
      this.environment.SUPABASE_SECRET_KEY,
      {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      },
    );
    return this.clientValue;
  }

  async verifyAccessToken(accessToken: string): Promise<AuthenticatedIdentity> {
    let claimsResult: Awaited<ReturnType<SupabaseClient["auth"]["getClaims"]>>;
    let userResult: Awaited<ReturnType<SupabaseClient["auth"]["getUser"]>>;
    try {
      [claimsResult, userResult] = await Promise.all([
        this.client.auth.getClaims(accessToken),
        this.client.auth.getUser(accessToken),
      ]);
    } catch {
      throw new ServiceUnavailableException("Authentication is temporarily unavailable.");
    }

    if (
      claimsResult.error ||
      userResult.error ||
      !claimsResult.data?.claims ||
      !userResult.data.user
    ) {
      const status = userResult.error?.status ?? claimsResult.error?.status;
      if (status && status >= 500) {
        throw new ServiceUnavailableException("Authentication is temporarily unavailable.");
      }
      throw new UnauthorizedException("The access token is invalid or expired.");
    }

    const claims = claimsResult.data.claims as Record<string, unknown>;
    const user = userResult.data.user;
    const expectedIssuer = new URL(
      "auth/v1",
      `${this.environment.SUPABASE_URL.replace(/\/$/, "")}/`,
    ).toString();
    return authenticatedIdentityFromProviderClaims(claims, user, accessToken, expectedIssuer);
  }

  async banUser(userId: string): Promise<void> {
    const { error } = await this.client.auth.admin.updateUserById(userId, {
      ban_duration: "876000h",
    });
    if (error)
      throw new ServiceUnavailableException("Account suspended; provider revocation is pending.");
  }

  async revokeCurrentSession(accessToken: string): Promise<void> {
    const { error } = await this.client.auth.admin.signOut(accessToken, "local");
    if (error) throw new ServiceUnavailableException("The session could not be revoked.");
  }

  async getConfirmedUser(userId: string): Promise<User | null> {
    const { data, error } = await this.client.auth.admin.getUserById(userId);
    if (error) throw new ServiceUnavailableException("Authentication is temporarily unavailable.");
    return data.user;
  }
}
