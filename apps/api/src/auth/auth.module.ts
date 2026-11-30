import { Module } from "@nestjs/common";
import { AccountsService } from "./accounts.service.js";
import { AuditService } from "./audit.service.js";
import { AuthorizationService } from "./authorization.service.js";
import { AuthController } from "./auth.controller.js";
import { ActiveAccountGuard } from "./guards/active-account.guard.js";
import { AdminMfaGuard } from "./guards/admin-mfa.guard.js";
import { AuthenticationGuard } from "./guards/authentication.guard.js";
import { PermissionGuard } from "./guards/permission.guard.js";
import { SupabaseAuthService } from "./supabase-auth.service.js";
import { UserAdministrationService } from "./user-administration.service.js";

@Module({
  controllers: [AuthController],
  providers: [
    AccountsService,
    AuditService,
    AuthorizationService,
    ActiveAccountGuard,
    AdminMfaGuard,
    AuthenticationGuard,
    PermissionGuard,
    SupabaseAuthService,
    UserAdministrationService,
  ],
  exports: [
    AccountsService,
    AuditService,
    AuthorizationService,
    ActiveAccountGuard,
    AdminMfaGuard,
    AuthenticationGuard,
    PermissionGuard,
    SupabaseAuthService,
  ],
})
export class AuthModule {}
