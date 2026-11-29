import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsString, Length } from "class-validator";
import { randomUUID } from "node:crypto";
import { AccountsService } from "./accounts.service.js";
import { AuthorizationService } from "./authorization.service.js";
import type { AuthenticatedIdentity, AuthenticatedRequest } from "./auth.types.js";
import { CurrentIdentity } from "./decorators/current-identity.decorator.js";
import { RequirePermission } from "./decorators/require-permission.decorator.js";
import { ActiveAccountGuard } from "./guards/active-account.guard.js";
import { AdminMfaGuard } from "./guards/admin-mfa.guard.js";
import { AuthenticationGuard } from "./guards/authentication.guard.js";
import { PermissionGuard } from "./guards/permission.guard.js";
import { UpdateProfileDto } from "./dto/update-profile.dto.js";
import { SupabaseAuthService } from "./supabase-auth.service.js";
import { UserAdministrationService } from "./user-administration.service.js";

class AssignRoleDto {
  @IsString()
  @Length(1, 80)
  roleKey!: string;
}

class AssignMembershipDto {
  @IsString()
  @Length(1, 80)
  roleKey!: string;
}

@ApiTags("Authentication and accounts")
@Controller()
export class AuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly supabaseAuth: SupabaseAuthService,
    private readonly authorization: AuthorizationService,
    private readonly administration: UserAdministrationService,
  ) {}

  @Get("auth/me")
  @UseGuards(AuthenticationGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get the authenticated identity and application profile" })
  async me(@CurrentIdentity() identity: AuthenticatedIdentity) {
    const profile = await this.accounts.ensureVerifiedProfile(identity);
    return {
      user: { id: identity.userId, email: identity.email, emailVerified: identity.emailVerified },
      profile,
    };
  }

  @Get("auth/permissions")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  @ApiBearerAuth()
  async permissions(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.accounts.permissionsFor(identity.userId);
  }

  @Post("auth/logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthenticationGuard)
  @ApiBearerAuth()
  async logout(@CurrentIdentity() identity: AuthenticatedIdentity): Promise<void> {
    await this.supabaseAuth.revokeCurrentSession(identity.accessToken);
  }

  @Get("profile")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  @ApiBearerAuth()
  async getProfile(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.accounts.getOwnProfile(identity.userId);
  }

  @Patch("profile")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  @ApiBearerAuth()
  async updateProfile(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body() input: UpdateProfileDto,
  ) {
    return this.accounts.updateOwnProfile(identity.userId, input);
  }

  @Get("memberships")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  @ApiBearerAuth()
  async memberships(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.accounts.membershipsFor(identity.userId);
  }

  @Get("admin/users")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("user.read")
  @ApiBearerAuth()
  async listUsers(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Query("limit") limit?: string,
    @Query("search") search?: string,
  ) {
    return this.administration.listUsers(identity.userId, limit, search);
  }

  @Post("admin/users/:userId/suspend")
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("user.manage")
  @ApiBearerAuth()
  async suspendUser(
    @Param("userId", ParseUUIDPipe) userId: string,
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() request: AuthenticatedRequest,
  ) {
    const requestId = request.requestId ?? randomUUID();
    await this.administration.suspendUser(identity.userId, userId, requestId);
    await this.supabaseAuth.banUser(userId);
    return { status: "suspended" as const };
  }

  @Post("admin/users/:userId/roles")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("role.assign")
  @ApiBearerAuth()
  async assignRole(
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() input: AssignRoleDto,
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.administration.assignUserRole(
      identity.userId,
      userId,
      input.roleKey,
      request.requestId ?? randomUUID(),
    );
  }

  @Delete("admin/users/:userId/roles/:roleKey")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("role.assign")
  @ApiBearerAuth()
  async removeRole(
    @Param("userId", ParseUUIDPipe) userId: string,
    @Param("roleKey") roleKey: string,
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.administration.removeUserRole(
      identity.userId,
      userId,
      roleKey,
      request.requestId ?? randomUUID(),
    );
  }

  @Post("admin/suppliers/:supplierId/members/:userId")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("member.manage", { supplierParam: "supplierId" })
  @ApiBearerAuth()
  async assignSupplierMember(
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() input: AssignMembershipDto,
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.administration.assignSupplierMember(
      identity.userId,
      supplierId,
      userId,
      input.roleKey,
      request.requestId ?? randomUUID(),
    );
  }

  @Post("admin/suppliers/:supplierId/branches/:branchId/members/:userId")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("member.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @ApiBearerAuth()
  async assignBranchMember(
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() input: AssignMembershipDto,
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.administration.assignBranchMember(
      identity.userId,
      supplierId,
      branchId,
      userId,
      input.roleKey,
      request.requestId ?? randomUUID(),
    );
  }

  @Delete("admin/suppliers/:supplierId/members/:userId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("member.manage", { supplierParam: "supplierId" })
  @ApiBearerAuth()
  async revokeSupplierMember(
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.administration.revokeSupplierMember(
      identity.userId,
      supplierId,
      userId,
      request.requestId ?? randomUUID(),
    );
  }

  @Delete("admin/suppliers/:supplierId/branches/:branchId/members/:userId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("member.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @ApiBearerAuth()
  async revokeBranchMember(
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.administration.revokeBranchMember(
      identity.userId,
      supplierId,
      branchId,
      userId,
      request.requestId ?? randomUUID(),
    );
  }
}
