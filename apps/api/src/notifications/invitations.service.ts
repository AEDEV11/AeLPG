import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "@aelpg/database";
import { DatabaseService } from "../database/database.service.js";
import type { AuthenticatedIdentity } from "../auth/auth.types.js";
import { encryptNotificationPayload } from "./payload-cipher.js";
import type { CreateBranchInvitationDto, CreateSupplierInvitationDto } from "./notification.dto.js";

type RequestOptions = { requestId: string };
type InviteContext = {
  supplierName: string;
  branchName: string | null;
  roleName: string;
  inviterName: string;
};
type InvitationResolution = {
  status: "PENDING" | "INVALID" | "EXPIRED";
  supplierName?: string;
  branchName?: string | null;
  roleName?: string;
  scope?: "SUPPLIER" | "BRANCH";
  expiresAt?: string;
};

function tokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function extractDatabaseCode(error: unknown): string {
  if (typeof error !== "object" || error === null) return "";
  const record = error as Record<string, unknown>;
  const meta =
    typeof record.meta === "object" && record.meta !== null
      ? (record.meta as Record<string, unknown>)
      : undefined;
  const cause =
    typeof record.cause === "object" && record.cause !== null
      ? (record.cause as Record<string, unknown>)
      : undefined;
  const driver =
    typeof meta?.driverAdapterError === "object" && meta.driverAdapterError !== null
      ? (meta.driverAdapterError as Record<string, unknown>)
      : undefined;
  const driverCause =
    typeof driver?.cause === "object" && driver.cause !== null
      ? (driver.cause as Record<string, unknown>)
      : undefined;
  return String(meta?.code ?? driverCause?.code ?? cause?.code ?? record.code ?? "");
}

function mapDatabaseError(error: unknown): never {
  const code = extractDatabaseCode(error);
  if (code === "42501")
    throw new ForbiddenException("You do not have permission to perform this action.");
  if (code === "P0002") throw new NotFoundException("The requested record was not found.");
  if (["23505", "23503", "55000"].includes(code)) {
    throw new ConflictException("The requested change is not valid in the current state.");
  }
  if (["22023", "23514"].includes(code))
    throw new BadRequestException("The submitted data is invalid.");
  throw error;
}

@Injectable()
export class InvitationsService {
  constructor(private readonly database: DatabaseService) {}

  async createSupplierInvitation(
    identity: AuthenticatedIdentity,
    supplierId: string,
    input: CreateSupplierInvitationDto,
    options: RequestOptions,
  ) {
    const email = input.email.trim().toLowerCase();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + (input.expiresInDays ?? 7) * 24 * 60 * 60 * 1000);
    const context = await this.invitationContext(identity.userId, supplierId, null, input.roleKey);
    const payload = this.protectDeliveryPayload(token, context, expiresAt);
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT public.aelpg_create_supplier_invitation(
          $1::uuid, NULL, $2, $3, $4, $5::timestamptz, $6::bytea, $7
        ) AS id`,
        supplierId,
        email,
        input.roleKey,
        tokenHash(token),
        expiresAt,
        payload,
        options.requestId,
      ),
    );
    return { id: rows[0]?.id, status: "PENDING" as const, invitedEmail: email, expiresAt };
  }

  async createBranchInvitation(
    identity: AuthenticatedIdentity,
    supplierId: string,
    branchId: string,
    input: CreateBranchInvitationDto,
    options: RequestOptions,
  ) {
    const email = input.email.trim().toLowerCase();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + (input.expiresInDays ?? 7) * 24 * 60 * 60 * 1000);
    const context = await this.invitationContext(
      identity.userId,
      supplierId,
      branchId,
      input.roleKey,
    );
    const payload = this.protectDeliveryPayload(token, context, expiresAt);
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT public.aelpg_create_supplier_invitation(
          $1::uuid, $2::uuid, $3, $4, $5, $6::timestamptz, $7::bytea, $8
        ) AS id`,
        supplierId,
        branchId,
        email,
        input.roleKey,
        tokenHash(token),
        expiresAt,
        payload,
        options.requestId,
      ),
    );
    return { id: rows[0]?.id, status: "PENDING" as const, invitedEmail: email, expiresAt };
  }

  async resolve(token: string): Promise<InvitationResolution> {
    const rows = await this.database.client.$queryRawUnsafe<
      Array<{ invitation: InvitationResolution }>
    >("SELECT public.aelpg_resolve_supplier_invitation($1) AS invitation", tokenHash(token));
    return rows[0]?.invitation ?? { status: "INVALID" };
  }

  async accept(identity: AuthenticatedIdentity, token: string, options: RequestOptions) {
    if (!identity.emailVerified)
      throw new ForbiddenException("Verify your email address before accepting an invitation.");
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ result: Record<string, unknown> }>>(
        "SELECT public.aelpg_accept_supplier_invitation($1, $2) AS result",
        tokenHash(token),
        options.requestId,
      ),
    );
    const result = rows[0]?.result;
    switch (result?.result) {
      case "ACCEPTED":
        return { accepted: true, supplierId: result.supplierId, branchId: result.branchId };
      case "EXPIRED":
        throw new GoneException("This invitation has expired.");
      case "EMAIL_MISMATCH":
        throw new ForbiddenException(
          "Sign in with the email address that received this invitation.",
        );
      case "ACCOUNT_INELIGIBLE":
        throw new ForbiddenException("An active, verified account is required.");
      case "INVITER_AUTHORITY_REVOKED":
      case "SUPPLIER_INELIGIBLE":
      case "BRANCH_INELIGIBLE":
      case "ROLE_INELIGIBLE":
      case "MEMBERSHIP_CONFLICT":
        throw new ConflictException(
          "This invitation can no longer be accepted. Contact the supplier administrator.",
        );
      default:
        throw new NotFoundException("This invitation is no longer valid.");
    }
  }

  async decline(identity: AuthenticatedIdentity, token: string, options: RequestOptions) {
    if (!identity.emailVerified)
      throw new ForbiddenException("Verify your email address before responding to an invitation.");
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ result: Record<string, unknown> }>>(
        "SELECT public.aelpg_decline_supplier_invitation($1, $2) AS result",
        tokenHash(token),
        options.requestId,
      ),
    );
    const result = rows[0]?.result;
    if (result?.result === "DECLINED") return { declined: true };
    if (result?.result === "EXPIRED") throw new GoneException("This invitation has expired.");
    if (result?.result === "EMAIL_MISMATCH") {
      throw new ForbiddenException("Sign in with the email address that received this invitation.");
    }
    if (result?.result === "ACCOUNT_INELIGIBLE")
      throw new ForbiddenException("An active account is required.");
    throw new NotFoundException("This invitation is no longer valid.");
  }

  async listInvitations(identity: AuthenticatedIdentity, supplierId: string, branchId?: string) {
    return this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe(
        `SELECT invitation.id, invitation.supplier_id AS "supplierId",
                invitation.branch_id AS "branchId", branch.name AS "branchName",
                invitation.invited_email AS "invitedEmail", role.key AS "roleKey",
                role.name AS "roleName", invitation.status,
                invitation.expires_at AS "expiresAt", invitation.last_sent_at AS "lastSentAt",
                invitation.created_at AS "createdAt", invitation.updated_at AS "updatedAt"
           FROM public.supplier_invitations invitation
           JOIN public.roles role ON role.id=invitation.invited_role_id
             AND role.scope=invitation.invited_role_scope
           LEFT JOIN public.branches branch ON branch.id=invitation.branch_id
             AND branch.supplier_id=invitation.supplier_id
          WHERE invitation.supplier_id=$1::uuid
            AND ($2::uuid IS NULL OR invitation.branch_id=$2::uuid)
          ORDER BY invitation.created_at DESC LIMIT 100`,
        supplierId,
        branchId ?? null,
      ),
    );
  }

  async getInvitation(
    identity: AuthenticatedIdentity,
    supplierId: string,
    invitationId: string,
  ): Promise<Record<string, unknown> & { branchId: string | null }> {
    const data = await this.run(identity.userId, async (transaction) => {
      const invitations = await transaction.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT invitation.id, invitation.supplier_id AS "supplierId",
                invitation.branch_id AS "branchId", branch.name AS "branchName",
                supplier.name AS "supplierName", invitation.invited_email AS "invitedEmail",
                role.key AS "roleKey", role.name AS "roleName", invitation.status,
                invitation.expires_at AS "expiresAt", invitation.last_sent_at AS "lastSentAt",
                invitation.created_at AS "createdAt", invitation.updated_at AS "updatedAt"
           FROM public.supplier_invitations invitation
           JOIN public.suppliers supplier ON supplier.id=invitation.supplier_id
           JOIN public.roles role ON role.id=invitation.invited_role_id
             AND role.scope=invitation.invited_role_scope
           LEFT JOIN public.branches branch ON branch.id=invitation.branch_id
             AND branch.supplier_id=invitation.supplier_id
          WHERE invitation.supplier_id=$1::uuid AND invitation.id=$2::uuid`,
        supplierId,
        invitationId,
      );
      if (!invitations[0]) throw new NotFoundException("Invitation not found.");
      const events = await transaction.$queryRawUnsafe(
        `SELECT event_type AS "eventType", from_status AS "fromStatus",
                to_status AS "toStatus", created_at AS "createdAt"
           FROM public.supplier_invitation_events
          WHERE supplier_id=$1::uuid AND invitation_id=$2::uuid
          ORDER BY created_at DESC LIMIT 100`,
        supplierId,
        invitationId,
      );
      return { ...invitations[0], branchId: invitations[0].branchId as string | null, events };
    });
    return data;
  }

  async resend(
    identity: AuthenticatedIdentity,
    supplierId: string,
    invitationId: string,
    options: RequestOptions,
  ) {
    const context = await this.existingInvitationContext(identity.userId, supplierId, invitationId);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const payload = this.protectDeliveryPayload(token, context, expiresAt, true);
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        `SELECT public.aelpg_resend_supplier_invitation(
          $1::uuid, $2::uuid, $3, $4::timestamptz, $5::bytea, $6
        ) AS changed`,
        supplierId,
        invitationId,
        tokenHash(token),
        expiresAt,
        payload,
        options.requestId,
      ),
    );
    if (rows[0]?.changed !== true)
      throw new ConflictException("Only a pending, unexpired invitation can be resent.");
    return { resent: true, expiresAt };
  }

  async endInvitation(
    identity: AuthenticatedIdentity,
    supplierId: string,
    invitationId: string,
    transition: "REVOKED" | "CANCELLED",
    options: RequestOptions,
  ) {
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_end_supplier_invitation($1::uuid, $2::uuid, $3, $4) AS changed",
        supplierId,
        invitationId,
        transition,
        options.requestId,
      ),
    );
    if (rows[0]?.changed !== true)
      throw new ConflictException("Only a pending invitation can be cancelled or revoked.");
    return { [transition.toLowerCase()]: true };
  }

  async listStaff(identity: AuthenticatedIdentity, supplierId: string, branchId?: string) {
    return this.run(identity.userId, async (transaction) => {
      if (branchId) {
        return transaction.$queryRawUnsafe(
          `SELECT member.user_id AS "userId", profile.first_name AS "firstName",
                  profile.last_name AS "lastName", profile.email, member.status,
                  role.key AS "roleKey", role.name AS "roleName", branch.name AS "branchName",
                  member.created_at AS "joinedAt", member.revoked_at AS "revokedAt"
             FROM public.branch_members member
             JOIN public.profiles profile ON profile.id=member.user_id
             JOIN public.roles role ON role.id=member.role_id AND role.scope=member.role_scope
             JOIN public.branches branch ON branch.id=member.branch_id AND branch.supplier_id=member.supplier_id
            WHERE member.supplier_id=$1::uuid AND member.branch_id=$2::uuid
            ORDER BY profile.last_name, profile.first_name LIMIT 200`,
          supplierId,
          branchId,
        );
      }
      return transaction.$queryRawUnsafe(
        `SELECT member.user_id AS "userId", profile.first_name AS "firstName",
                profile.last_name AS "lastName", profile.email, member.status,
                coalesce(jsonb_agg(jsonb_build_object('key', role.key, 'name', role.name))
                  FILTER (WHERE role.id IS NOT NULL), '[]'::jsonb) AS roles,
                member.created_at AS "joinedAt", member.revoked_at AS "revokedAt",
                coalesce((
                  SELECT jsonb_agg(jsonb_build_object(
                    'branchId', branch_member.branch_id, 'branchName', branch.name,
                    'status', branch_member.status, 'roleKey', branch_role.key
                  ) ORDER BY branch.name)
                    FROM public.branch_members branch_member
                    JOIN public.branches branch ON branch.id=branch_member.branch_id
                      AND branch.supplier_id=branch_member.supplier_id
                    JOIN public.roles branch_role ON branch_role.id=branch_member.role_id
                      AND branch_role.scope=branch_member.role_scope
                   WHERE branch_member.supplier_id=member.supplier_id
                     AND branch_member.user_id=member.user_id
                ), '[]'::jsonb) AS "branchAssignments"
           FROM public.supplier_members member
           JOIN public.profiles profile ON profile.id=member.user_id
           LEFT JOIN public.supplier_member_roles member_role
             ON member_role.supplier_member_id=member.id AND member_role.supplier_id=member.supplier_id
           LEFT JOIN public.roles role ON role.id=member_role.role_id AND role.scope=member_role.role_scope
          WHERE member.supplier_id=$1::uuid
          GROUP BY member.id, member.user_id, profile.first_name, profile.last_name,
                   profile.email, member.status, member.created_at, member.revoked_at
          ORDER BY profile.last_name, profile.first_name LIMIT 200`,
        supplierId,
      );
    });
  }

  async setMemberRole(
    identity: AuthenticatedIdentity,
    supplierId: string,
    userId: string,
    roleKey: string,
    options: RequestOptions,
  ) {
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_set_supplier_member_role($1::uuid, $2::uuid, $3, $4) AS changed",
        supplierId,
        userId,
        roleKey,
        options.requestId,
      ),
    );
    if (rows[0]?.changed !== true)
      throw new ConflictException("The member already has that role or cannot be changed.");
    return { updated: true };
  }

  async revokeSupplierMember(
    identity: AuthenticatedIdentity,
    supplierId: string,
    userId: string,
    options: RequestOptions,
  ) {
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_revoke_supplier_member($1::uuid, $2::uuid, $3) AS changed",
        userId,
        supplierId,
        options.requestId,
      ),
    );
    if (rows[0]?.changed !== true)
      throw new NotFoundException("Active supplier membership not found.");
    return { revoked: true };
  }

  async revokeBranchMember(
    identity: AuthenticatedIdentity,
    supplierId: string,
    branchId: string,
    userId: string,
    options: RequestOptions,
  ) {
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_revoke_branch_member($1::uuid, $2::uuid, $3::uuid, $4) AS changed",
        userId,
        supplierId,
        branchId,
        options.requestId,
      ),
    );
    if (rows[0]?.changed !== true)
      throw new NotFoundException("Active branch membership not found.");
    return { revoked: true };
  }

  async listNotifications(
    identity: AuthenticatedIdentity,
    limitInput?: number,
    cursorInput?: string,
  ) {
    const limit = limitInput ?? 20;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50)
      throw new BadRequestException("Limit must be between 1 and 50.");
    let cursor: [string, string] | null = null;
    if (cursorInput) {
      try {
        const parsed = JSON.parse(
          Buffer.from(cursorInput, "base64url").toString("utf8"),
        ) as unknown;
        if (
          !Array.isArray(parsed) ||
          parsed.length !== 2 ||
          typeof parsed[0] !== "string" ||
          typeof parsed[1] !== "string"
        ) {
          throw new Error("invalid cursor");
        }
        if (Number.isNaN(Date.parse(parsed[0])) || !/^[0-9a-f-]{36}$/i.test(parsed[1]))
          throw new Error("invalid cursor");
        cursor = [parsed[0], parsed[1]];
      } catch {
        throw new BadRequestException("Notification cursor is invalid.");
      }
    }
    return this.run(identity.userId, async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT id, supplier_id AS "supplierId", branch_id AS "branchId", event_type AS "eventType", title, message,
                resource_type AS "resourceType", resource_id AS "resourceId",
                read_at AS "readAt", created_at AS "createdAt"
           FROM public.notifications
          WHERE recipient_user_id=$1::uuid
            AND ($2::timestamptz IS NULL OR (created_at, id) < ($2::timestamptz, $3::uuid))
          ORDER BY created_at DESC, id DESC LIMIT $4`,
        identity.userId,
        cursor?.[0] ?? null,
        cursor?.[1] ?? null,
        limit + 1,
      );
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      const createdAt =
        last?.createdAt instanceof Date ? last.createdAt.toISOString() : last?.createdAt;
      const nextCursor =
        hasMore && typeof createdAt === "string" && typeof last?.id === "string"
          ? Buffer.from(JSON.stringify([createdAt, last.id])).toString("base64url")
          : null;
      return { items, nextCursor };
    });
  }

  async unreadCount(identity: AuthenticatedIdentity) {
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ count: bigint }>>(
        "SELECT count(*)::bigint AS count FROM public.notifications WHERE recipient_user_id=$1::uuid AND read_at IS NULL",
        identity.userId,
      ),
    );
    return { unreadCount: Number(rows[0]?.count ?? 0n) };
  }

  async markNotificationRead(identity: AuthenticatedIdentity, notificationId: string) {
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_mark_notification_read($1::uuid) AS changed",
        notificationId,
      ),
    );
    if (rows[0]?.changed !== true) throw new NotFoundException("Notification not found.");
    return { read: true };
  }

  async markAllNotificationsRead(identity: AuthenticatedIdentity) {
    const rows = await this.run(identity.userId, (transaction) =>
      transaction.$queryRawUnsafe<Array<{ changed: number }>>(
        "SELECT public.aelpg_mark_all_notifications_read() AS changed",
      ),
    );
    return { markedRead: rows[0]?.changed ?? 0 };
  }

  private async invitationContext(
    userId: string,
    supplierId: string,
    branchId: string | null,
    roleKey: string,
  ): Promise<InviteContext> {
    return this.run(userId, async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<InviteContext>>(
        `SELECT supplier.name AS "supplierName", branch.name AS "branchName",
                role.name AS "roleName", concat_ws(' ', actor.first_name, actor.last_name) AS "inviterName"
           FROM public.suppliers supplier
           JOIN public.roles role ON role.key=$3
           JOIN public.profiles actor ON actor.id=$4::uuid
           LEFT JOIN public.branches branch ON branch.id=$2::uuid AND branch.supplier_id=supplier.id
          WHERE supplier.id=$1::uuid`,
        supplierId,
        branchId,
        roleKey,
        userId,
      );
      if (!rows[0]) throw new NotFoundException("Supplier or branch not found.");
      return rows[0];
    });
  }

  private async existingInvitationContext(
    userId: string,
    supplierId: string,
    invitationId: string,
  ): Promise<InviteContext> {
    return this.run(userId, async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<InviteContext>>(
        `SELECT supplier.name AS "supplierName", branch.name AS "branchName",
                role.name AS "roleName", concat_ws(' ', actor.first_name, actor.last_name) AS "inviterName"
           FROM public.supplier_invitations invitation
           JOIN public.suppliers supplier ON supplier.id=invitation.supplier_id
           JOIN public.roles role ON role.id=invitation.invited_role_id AND role.scope=invitation.invited_role_scope
           JOIN public.profiles actor ON actor.id=$3::uuid
           LEFT JOIN public.branches branch ON branch.id=invitation.branch_id AND branch.supplier_id=invitation.supplier_id
          WHERE invitation.id=$2::uuid AND invitation.supplier_id=$1::uuid`,
        supplierId,
        invitationId,
        userId,
      );
      if (!rows[0]) throw new NotFoundException("Invitation not found.");
      return rows[0];
    });
  }

  private protectDeliveryPayload(
    token: string,
    context: InviteContext,
    expiresAt: Date,
    resend = false,
  ): Buffer {
    let url: URL;
    try {
      const configured = process.env.APP_URL;
      if (!configured) throw new Error("APP_URL is not configured.");
      url = new URL("/invitation", configured);
      if (
        url.protocol !== "https:" &&
        !(process.env.NODE_ENV !== "production" && url.protocol === "http:")
      ) {
        throw new Error("The configured application origin must use HTTPS.");
      }
      if (url.username || url.password || url.search || url.hash)
        throw new Error("APP_URL must be a trusted origin.");
    } catch {
      throw new ServiceUnavailableException("Invitation delivery is not configured.");
    }
    url.hash = token;
    try {
      return encryptNotificationPayload({
        ...context,
        invitationUrl: url.toString(),
        expiresAt: expiresAt.toISOString(),
        resend,
      });
    } catch {
      throw new ServiceUnavailableException("Invitation delivery encryption is not configured.");
    }
  }

  private async run<T>(
    userId: string,
    callback: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.database.withIdentity(userId, callback);
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException ||
        error instanceof ForbiddenException ||
        error instanceof GoneException ||
        error instanceof NotFoundException ||
        error instanceof ServiceUnavailableException
      )
        throw error;
      mapDatabaseError(error);
    }
  }
}

export function invitationRequestId(requestId?: string): RequestOptions {
  return { requestId: requestId ?? randomUUID() };
}
