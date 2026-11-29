import { ExecutionContext, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { jest } from "@jest/globals";
import { AdminMfaGuard } from "../src/auth/guards/admin-mfa.guard.js";
import { AuthenticationGuard } from "../src/auth/guards/authentication.guard.js";
import { PermissionGuard } from "../src/auth/guards/permission.guard.js";
import type { AuthenticatedRequest } from "../src/auth/auth.types.js";

function contextFor(request: AuthenticatedRequest, handler: object = {}) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => handler,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

describe("authentication and authorization guards", () => {
  it("rejects missing bearer tokens", async () => {
    const verifyAccessToken = jest.fn();
    const guard = new AuthenticationGuard({ verifyAccessToken } as never);

    await expect(guard.canActivate(contextFor({ headers: {}, params: {} }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(verifyAccessToken).not.toHaveBeenCalled();
  });

  it("attaches the provider-verified identity to the request", async () => {
    const identity = {
      userId: "00000000-0000-4000-8000-000000000001",
      email: "customer@example.test",
      emailVerified: true,
      emailConfirmedAt: "2026-01-01T00:00:00Z",
      aal: "aal1" as const,
      accessToken: "verified-token",
      userMetadata: {},
    };
    const request: AuthenticatedRequest = {
      headers: { authorization: "Bearer verified-token" },
      params: {},
    };
    const guard = new AuthenticationGuard({
      verifyAccessToken: jest.fn().mockResolvedValue(identity),
    } as never);

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.identity).toEqual(identity);
  });

  it("requires AAL2 for sensitive operations", async () => {
    const guard = new AdminMfaGuard({
      recordDenied: jest.fn().mockResolvedValue(undefined),
    } as never);
    const request: AuthenticatedRequest = {
      headers: {},
      params: {},
      identity: {
        userId: "00000000-0000-4000-8000-000000000001",
        email: "admin@example.test",
        emailVerified: true,
        emailConfirmedAt: "2026-01-01T00:00:00Z",
        aal: "aal1",
        accessToken: "verified-token",
        userMetadata: {},
      },
    };
    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(ForbiddenException);
    request.identity = { ...request.identity!, aal: "aal2" };
    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
  });

  it("denies a permission requirement when the tenant authorization check fails", async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({
        permission: "branch.read",
        supplierParam: "supplierId",
        branchParam: "branchId",
      }),
    };
    const authorization = { hasPermission: jest.fn().mockResolvedValue(false) };
    const guard = new PermissionGuard(
      reflector as never,
      authorization as never,
      { recordDenied: jest.fn().mockResolvedValue(undefined) } as never,
    );
    const request: AuthenticatedRequest = {
      headers: {},
      params: {
        supplierId: "00000000-0000-4000-8000-000000000002",
        branchId: "00000000-0000-4000-8000-000000000003",
      },
      identity: {
        userId: "00000000-0000-4000-8000-000000000001",
        email: "manager@example.test",
        emailVerified: true,
        emailConfirmedAt: "2026-01-01T00:00:00Z",
        aal: "aal2",
        accessToken: "verified-token",
        userMetadata: {},
      },
    };

    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(ForbiddenException);
    expect(authorization.hasPermission).toHaveBeenCalledWith(request.identity!.userId, {
      permission: "branch.read",
      supplierId: request.params.supplierId,
      branchId: request.params.branchId,
    });
  });
});
