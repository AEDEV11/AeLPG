export interface AuthenticatedIdentity {
  readonly userId: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly emailConfirmedAt: string | null;
  readonly aal: "aal1" | "aal2" | null;
  readonly accessToken: string;
  readonly userMetadata: Readonly<Record<string, unknown>>;
}

export interface AuthenticatedRequest {
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly params: Readonly<Record<string, string | undefined>>;
  identity?: AuthenticatedIdentity;
  requestId?: string;
}
