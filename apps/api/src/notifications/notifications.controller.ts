import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  NotFoundException,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { randomUUID } from "node:crypto";
import type { AuthenticatedIdentity, AuthenticatedRequest } from "../auth/auth.types.js";
import { CurrentIdentity } from "../auth/decorators/current-identity.decorator.js";
import { RequirePermission } from "../auth/decorators/require-permission.decorator.js";
import { ActiveAccountGuard } from "../auth/guards/active-account.guard.js";
import { AuthenticationGuard } from "../auth/guards/authentication.guard.js";
import { PermissionGuard } from "../auth/guards/permission.guard.js";
import {
  ChangeSupplierMemberRoleDto,
  CreateBranchInvitationDto,
  CreateSupplierInvitationDto,
  InvitationTokenDto,
  NotificationListQueryDto,
} from "./notification.dto.js";
import { InvitationsService } from "./invitations.service.js";

function requestOptions(request: AuthenticatedRequest) {
  return { requestId: request.requestId ?? randomUUID() };
}

@ApiTags("Staff invitations")
@Controller("invitations")
export class InvitationResponseController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post("resolve")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  @Header("Referrer-Policy", "no-referrer")
  @Header("X-Robots-Tag", "noindex, nofollow")
  @ApiOperation({ summary: "Resolve a single-use staff invitation token with limited context" })
  @ApiBody({ type: InvitationTokenDto })
  @ApiResponse({
    status: 200,
    description: "Pending, expired, or invalid invitation with minimal context.",
  })
  resolve(@Body() input: InvitationTokenDto) {
    return this.invitations.resolve(input.token);
  }

  @Post("accept")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  @Header("Referrer-Policy", "no-referrer")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Accept an invitation for the verified authenticated identity" })
  @ApiBody({ type: InvitationTokenDto })
  @ApiResponse({ status: 200, description: "Membership activation result." })
  accept(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body() input: InvitationTokenDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.accept(identity, input.token, requestOptions(request));
  }

  @Post("decline")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  @Header("Referrer-Policy", "no-referrer")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Decline an invitation for the verified authenticated identity" })
  @ApiBody({ type: InvitationTokenDto })
  @ApiResponse({ status: 200, description: "Invitation decline result." })
  decline(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body() input: InvitationTokenDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.decline(identity, input.token, requestOptions(request));
  }
}

@ApiTags("Supplier staff")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
@Controller("suppliers")
export class SupplierStaffController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get(":supplierId/staff")
  @RequirePermission("member.read", { supplierParam: "supplierId" })
  @ApiOperation({ summary: "List supplier memberships and authorized branch assignments" })
  listStaff(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.invitations.listStaff(identity, supplierId);
  }

  @Get(":supplierId/invitations")
  @RequirePermission("member.read", { supplierParam: "supplierId" })
  @ApiOperation({ summary: "List supplier invitation history without token material" })
  listInvitations(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.invitations.listInvitations(identity, supplierId);
  }

  @Get(":supplierId/invitations/:invitationId")
  @RequirePermission("member.read", { supplierParam: "supplierId" })
  @ApiOperation({ summary: "Read invitation details and transition history" })
  getInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
  ) {
    return this.invitations.getInvitation(identity, supplierId, invitationId);
  }

  @Post(":supplierId/invitations")
  @RequirePermission("member.invite", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a supplier-scoped staff invitation" })
  @ApiBody({ type: CreateSupplierInvitationDto })
  createSupplierInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Body() input: CreateSupplierInvitationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.createSupplierInvitation(
      identity,
      supplierId,
      input,
      requestOptions(request),
    );
  }

  @Post(":supplierId/invitations/:invitationId/resend")
  @RequirePermission("member.manage", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Replace the token and resend a pending supplier invitation" })
  resendSupplierInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.resend(identity, supplierId, invitationId, requestOptions(request));
  }

  @Post(":supplierId/invitations/:invitationId/revoke")
  @RequirePermission("member.manage", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke a pending supplier invitation" })
  revokeSupplierInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.endInvitation(
      identity,
      supplierId,
      invitationId,
      "REVOKED",
      requestOptions(request),
    );
  }

  @Post(":supplierId/invitations/:invitationId/cancel")
  @RequirePermission("member.manage", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancel a pending supplier invitation" })
  cancelSupplierInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.endInvitation(
      identity,
      supplierId,
      invitationId,
      "CANCELLED",
      requestOptions(request),
    );
  }

  @Patch(":supplierId/staff/:userId/role")
  @RequirePermission("member.manage", { supplierParam: "supplierId" })
  @ApiOperation({ summary: "Change a supplier staff role within the caller's authority" })
  @ApiBody({ type: ChangeSupplierMemberRoleDto })
  changeMemberRole(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body() input: ChangeSupplierMemberRoleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.setMemberRole(
      identity,
      supplierId,
      userId,
      input.roleKey,
      requestOptions(request),
    );
  }

  @Delete(":supplierId/staff/:userId")
  @RequirePermission("member.manage", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke an active supplier membership" })
  revokeSupplierMember(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.revokeSupplierMember(
      identity,
      supplierId,
      userId,
      requestOptions(request),
    );
  }

  @Get(":supplierId/branches/:branchId/staff")
  @RequirePermission("member.read", { supplierParam: "supplierId", branchParam: "branchId" })
  @ApiOperation({ summary: "List memberships limited to an authorized branch" })
  listBranchStaff(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.invitations.listStaff(identity, supplierId, branchId);
  }

  @Get(":supplierId/branches/:branchId/invitations")
  @RequirePermission("member.read", { supplierParam: "supplierId", branchParam: "branchId" })
  @ApiOperation({ summary: "List invitation history for one authorized branch" })
  listBranchInvitations(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.invitations.listInvitations(identity, supplierId, branchId);
  }

  @Get(":supplierId/branches/:branchId/invitations/:invitationId")
  @RequirePermission("member.read", { supplierParam: "supplierId", branchParam: "branchId" })
  @ApiOperation({ summary: "Read one branch invitation and its history" })
  getBranchInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
  ) {
    return this.invitations.getInvitation(identity, supplierId, invitationId).then((result) => {
      if (result.branchId !== branchId) throw new NotFoundException("Invitation not found.");
      return result;
    });
  }

  @Post(":supplierId/branches/:branchId/invitations")
  @RequirePermission("member.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a branch-scoped staff invitation" })
  @ApiBody({ type: CreateBranchInvitationDto })
  createBranchInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Body() input: CreateBranchInvitationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.createBranchInvitation(
      identity,
      supplierId,
      branchId,
      input,
      requestOptions(request),
    );
  }

  @Post(":supplierId/branches/:branchId/invitations/:invitationId/resend")
  @RequirePermission("member.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Resend a pending invitation scoped to an authorized branch" })
  resendBranchInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.getInvitation(identity, supplierId, invitationId).then((item) => {
      if (item.branchId !== branchId) throw new NotFoundException("Invitation not found.");
      return this.invitations.resend(identity, supplierId, invitationId, requestOptions(request));
    });
  }

  @Post(":supplierId/branches/:branchId/invitations/:invitationId/revoke")
  @RequirePermission("member.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke a branch-scoped invitation" })
  revokeBranchInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.getInvitation(identity, supplierId, invitationId).then((item) => {
      if (item.branchId !== branchId) throw new NotFoundException("Invitation not found.");
      return this.invitations.endInvitation(
        identity,
        supplierId,
        invitationId,
        "REVOKED",
        requestOptions(request),
      );
    });
  }

  @Post(":supplierId/branches/:branchId/invitations/:invitationId/cancel")
  @RequirePermission("member.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Cancel a branch-scoped invitation" })
  cancelBranchInvitation(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("invitationId", ParseUUIDPipe) invitationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.getInvitation(identity, supplierId, invitationId).then((item) => {
      if (item.branchId !== branchId) throw new NotFoundException("Invitation not found.");
      return this.invitations.endInvitation(
        identity,
        supplierId,
        invitationId,
        "CANCELLED",
        requestOptions(request),
      );
    });
  }

  @Delete(":supplierId/branches/:branchId/staff/:userId")
  @RequirePermission("member.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Revoke an active branch membership" })
  revokeBranchMember(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.invitations.revokeBranchMember(
      identity,
      supplierId,
      branchId,
      userId,
      requestOptions(request),
    );
  }
}

@ApiTags("Notifications")
@ApiBearerAuth()
@UseGuards(AuthenticationGuard, ActiveAccountGuard)
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  @ApiOperation({ summary: "List the authenticated recipient's paginated notifications" })
  list(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Query() query: NotificationListQueryDto,
  ) {
    return this.invitations.listNotifications(identity, query.limit, query.cursor);
  }

  @Get("unread-count")
  @ApiOperation({ summary: "Return the authenticated recipient's unread notification count" })
  unreadCount(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.invitations.unreadCount(identity);
  }

  @Patch(":notificationId/read")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark one owned notification as read" })
  markRead(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("notificationId", ParseUUIDPipe) notificationId: string,
  ) {
    return this.invitations.markNotificationRead(identity, notificationId);
  }

  @Patch("read-all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark all owned notifications as read" })
  markAllRead(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.invitations.markAllNotificationsRead(identity);
  }
}
