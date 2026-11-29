import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "../auth.types.js";
import {
  PERMISSION_METADATA,
  type PermissionRequirement,
} from "../decorators/require-permission.decorator.js";
import { AuthorizationService } from "../authorization.service.js";
import { AuditService } from "../audit.service.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authorization: AuthorizationService,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement = this.reflector.getAllAndOverride<PermissionRequirement>(
      PERMISSION_METADATA,
      [context.getHandler(), context.getClass()],
    );
    if (!requirement) throw new ForbiddenException("Authorization requirements are missing.");

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.identity) throw new ForbiddenException();
    const params = request.params as Record<string, string | undefined>;
    const scope: { permission: string; supplierId?: string; branchId?: string } = {
      permission: requirement.permission,
    };
    const supplierId = requirement.supplierParam ? params[requirement.supplierParam] : undefined;
    const branchId = requirement.branchParam ? params[requirement.branchParam] : undefined;
    if (supplierId) scope.supplierId = supplierId;
    if (branchId) scope.branchId = branchId;
    if (
      (scope.supplierId && !UUID_PATTERN.test(scope.supplierId)) ||
      (scope.branchId && !UUID_PATTERN.test(scope.branchId))
    ) {
      await this.audit.recordDenied({
        actorId: request.identity.userId,
        action: "authorization.permission_denied",
        detail: requirement.permission,
        ...(request.requestId ? { requestId: request.requestId } : {}),
      });
      throw new ForbiddenException("You do not have permission to perform this action.");
    }
    const allowed = await this.authorization.hasPermission(request.identity.userId, scope);
    if (!allowed) {
      await this.audit.recordDenied({
        actorId: request.identity.userId,
        action: "authorization.permission_denied",
        detail: requirement.permission,
        ...(request.requestId ? { requestId: request.requestId } : {}),
        ...(scope.supplierId ? { supplierId: scope.supplierId } : {}),
      });
      throw new ForbiddenException("You do not have permission to perform this action.");
    }
    return true;
  }
}
