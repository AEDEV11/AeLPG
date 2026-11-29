import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@aelpg/database";
import { AuditService } from "./audit.service.js";
import { DatabaseService } from "../database/database.service.js";

@Injectable()
export class UserAdministrationService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async listUsers(actorId: string, limitInput?: string, searchInput?: string) {
    const parsedLimit = limitInput === undefined ? 25 : Number(limitInput);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException("Limit must be between 1 and 100.");
    }
    const search = searchInput?.trim().slice(0, 100);
    return this.database.withIdentity(actorId, async (transaction) => {
      const profiles = await transaction.profile.findMany({
        ...(search
          ? {
              where: {
                OR: [
                  { email: { contains: search, mode: "insensitive" } },
                  { firstName: { contains: search, mode: "insensitive" } },
                  { lastName: { contains: search, mode: "insensitive" } },
                ],
              },
            }
          : {}),
        orderBy: { createdAt: "desc" },
        take: parsedLimit,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          accountStatus: true,
          createdAt: true,
        },
      });
      return profiles;
    });
  }

  async suspendUser(actorId: string, userId: string, requestId: string): Promise<void> {
    await this.run(actorId, requestId, "account.suspend", async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_suspend_profile($1::uuid, $2) AS changed",
        userId,
        requestId,
      );
      if (rows[0]?.changed !== true) throw new NotFoundException("User not found or deactivated.");
    });
  }

  async assignUserRole(actorId: string, userId: string, roleKey: string, requestId: string) {
    return this.run(actorId, requestId, "user.role_assigned", async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_assign_user_role($1::uuid, $2, $3) AS changed",
        userId,
        roleKey,
        requestId,
      );
      if (rows[0]?.changed !== true) throw new ConflictException("The role is already assigned.");
      return { assigned: true };
    });
  }

  async removeUserRole(actorId: string, userId: string, roleKey: string, requestId: string) {
    return this.run(actorId, requestId, "user.role_removed", async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_remove_user_role($1::uuid, $2, $3) AS changed",
        userId,
        roleKey,
        requestId,
      );
      if (rows[0]?.changed !== true) throw new NotFoundException("Role assignment not found.");
      return { removed: true };
    });
  }

  async assignSupplierMember(
    actorId: string,
    supplierId: string,
    userId: string,
    roleKey: string,
    requestId: string,
  ) {
    return this.run(actorId, requestId, "supplier.member_role_assigned", async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_assign_supplier_member($1::uuid, $2::uuid, $3, $4) AS changed",
        userId,
        supplierId,
        roleKey,
        requestId,
      );
      if (rows[0]?.changed !== true)
        throw new ConflictException("The supplier role is already assigned.");
      return { assigned: true };
    });
  }

  async assignBranchMember(
    actorId: string,
    supplierId: string,
    branchId: string,
    userId: string,
    roleKey: string,
    requestId: string,
  ) {
    return this.run(actorId, requestId, "branch.member_role_assigned", async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_assign_branch_member($1::uuid, $2::uuid, $3::uuid, $4, $5) AS changed",
        userId,
        supplierId,
        branchId,
        roleKey,
        requestId,
      );
      if (rows[0]?.changed !== true)
        throw new ConflictException("The branch role is already assigned.");
      return { assigned: true };
    });
  }

  async revokeSupplierMember(
    actorId: string,
    supplierId: string,
    userId: string,
    requestId: string,
  ) {
    return this.run(actorId, requestId, "supplier.member_revoked", async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_revoke_supplier_member($1::uuid, $2::uuid, $3) AS changed",
        userId,
        supplierId,
        requestId,
      );
      if (rows[0]?.changed !== true) throw new NotFoundException("Supplier membership not found.");
      return { revoked: true };
    });
  }

  async revokeBranchMember(
    actorId: string,
    supplierId: string,
    branchId: string,
    userId: string,
    requestId: string,
  ) {
    return this.run(actorId, requestId, "branch.member_revoked", async (transaction) => {
      const rows = await transaction.$queryRawUnsafe<Array<{ changed: boolean }>>(
        "SELECT public.aelpg_revoke_branch_member($1::uuid, $2::uuid, $3::uuid, $4) AS changed",
        userId,
        supplierId,
        branchId,
        requestId,
      );
      if (rows[0]?.changed !== true) throw new NotFoundException("Branch membership not found.");
      return { revoked: true };
    });
  }

  private async run<T>(
    actorId: string,
    requestId: string,
    deniedAction: string,
    callback: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.database.withIdentity(actorId, callback);
    } catch (error) {
      const code = this.databaseErrorCode(error);
      if (code === "42501") {
        await this.audit.recordDenied({
          actorId,
          action: "authorization.operation_denied",
          detail: deniedAction,
          requestId,
        });
        throw new ForbiddenException("You do not have permission to perform this action.");
      }
      if (code === "23503" || code === "P0002" || code === "P2003") {
        throw new NotFoundException("The requested record was not found.");
      }
      if (code === "23505" || code === "P2002") {
        throw new ConflictException("The requested assignment already exists.");
      }
      throw error;
    }
  }

  private databaseErrorCode(error: unknown): string {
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
    const adapter =
      typeof meta?.driverAdapterError === "object" && meta.driverAdapterError !== null
        ? (meta.driverAdapterError as Record<string, unknown>)
        : undefined;
    const adapterCause =
      typeof adapter?.cause === "object" && adapter.cause !== null
        ? (adapter.cause as Record<string, unknown>)
        : undefined;
    const candidates = [
      adapterCause?.originalCode,
      adapterCause?.code,
      meta?.code,
      cause?.code,
      record.code,
    ];
    return candidates.find((value): value is string => typeof value === "string") ?? "";
  }
}
