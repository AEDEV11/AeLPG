import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth.types.js";
import { AccountsService } from "../accounts.service.js";

@Injectable()
export class ActiveAccountGuard implements CanActivate {
  constructor(private readonly accounts: AccountsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.identity) throw new ForbiddenException();
    const status = await this.accounts.getStatus(request.identity.userId);
    if (status !== "ACTIVE" || !request.identity.emailVerified) {
      throw new ForbiddenException("An active, verified account is required.");
    }
    return true;
  }
}
