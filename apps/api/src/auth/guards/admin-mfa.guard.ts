import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth.types.js";
import { AuditService } from "../audit.service.js";

@Injectable()
export class AdminMfaGuard implements CanActivate {
  constructor(private readonly audit: AuditService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.identity || request.identity.aal !== "aal2") {
      if (request.identity) {
        await this.audit.recordDenied({
          actorId: request.identity.userId,
          action: "authorization.mfa_denied",
          ...(request.requestId ? { requestId: request.requestId } : {}),
        });
      }
      throw new ForbiddenException("A verified administrator MFA session is required.");
    }
    return true;
  }
}
