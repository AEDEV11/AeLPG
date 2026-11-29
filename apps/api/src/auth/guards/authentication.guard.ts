import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth.types.js";
import { SupabaseAuthService } from "../supabase-auth.service.js";

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(private readonly supabaseAuth: SupabaseAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const match = typeof header === "string" ? /^Bearer\s+([^\s]+)$/i.exec(header) : null;
    if (!match) throw new UnauthorizedException("Authentication is required.");

    request.identity = await this.supabaseAuth.verifyAccessToken(match[1]!);
    return true;
  }
}
