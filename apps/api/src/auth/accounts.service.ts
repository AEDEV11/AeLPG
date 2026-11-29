import { Injectable, NotFoundException } from "@nestjs/common";
import type { AccountStatus } from "@aelpg/database";
import { DatabaseService } from "../database/database.service.js";
import type { AuthenticatedIdentity } from "./auth.types.js";

@Injectable()
export class AccountsService {
  constructor(private readonly database: DatabaseService) {}

  async ensureVerifiedProfile(identity: AuthenticatedIdentity) {
    if (!identity.emailVerified) return null;
    return this.database.withIdentity(identity.userId, async (transaction) => {
      let profile = await transaction.profile.findUnique({ where: { id: identity.userId } });
      if (!profile) {
        const firstName = this.metadataName(identity.userMetadata, "first_name", "Customer");
        const lastName = this.metadataName(identity.userMetadata, "last_name", "User");
        await transaction.$queryRawUnsafe(
          "SELECT public.aelpg_register_profile($1::uuid, $2, $3, $4)",
          identity.userId,
          identity.email,
          firstName,
          lastName,
        );
      }

      await transaction.$queryRawUnsafe(
        "SELECT public.aelpg_activate_profile($1) AS activated",
        identity.email,
      );
      profile = await transaction.profile.findUnique({ where: { id: identity.userId } });
      return profile;
    });
  }

  async getStatus(userId: string): Promise<AccountStatus | null> {
    return this.database.withIdentity(userId, async (transaction) => {
      const profile = await transaction.profile.findUnique({
        where: { id: userId },
        select: { accountStatus: true },
      });
      return profile?.accountStatus ?? null;
    });
  }

  async getOwnProfile(userId: string) {
    return this.database.withIdentity(userId, async (transaction) => {
      const profile = await transaction.profile.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phoneNumber: true,
          avatarUrl: true,
          accountStatus: true,
          preferredLanguage: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      if (!profile) throw new NotFoundException("Profile not found.");
      return profile;
    });
  }

  async updateOwnProfile(
    userId: string,
    input: {
      firstName?: string;
      lastName?: string;
      phoneNumber?: string | null;
      avatarUrl?: string | null;
      preferredLanguage?: string;
    },
  ) {
    return this.database.withIdentity(userId, async (transaction) => {
      const update = await transaction.profile.updateMany({
        where: { id: userId },
        data: input,
      });
      if (update.count === 0) throw new NotFoundException("Profile not found.");
      return transaction.profile.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phoneNumber: true,
          avatarUrl: true,
          accountStatus: true,
          preferredLanguage: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });
  }

  async permissionsFor(userId: string) {
    return this.database.withIdentity(userId, async (transaction) => {
      const [assignments, supplierMemberships, branchMemberships] = await Promise.all([
        transaction.userRole.findMany({
          where: { userId },
          select: {
            roleScope: true,
            role: {
              select: {
                key: true,
                rolePermissions: { select: { permission: { select: { key: true } } } },
              },
            },
          },
        }),
        transaction.supplierMember.findMany({
          where: { userId, status: "ACTIVE", supplier: { status: "ACTIVE" } },
          select: {
            supplierId: true,
            roles: {
              select: {
                role: {
                  select: {
                    key: true,
                    rolePermissions: { select: { permission: { select: { key: true } } } },
                  },
                },
              },
            },
          },
        }),
        transaction.branchMember.findMany({
          where: {
            userId,
            status: "ACTIVE",
            branch: { status: "ACTIVE", supplier: { status: "ACTIVE" } },
          },
          select: {
            supplierId: true,
            branchId: true,
            role: {
              select: {
                key: true,
                rolePermissions: { select: { permission: { select: { key: true } } } },
              },
            },
          },
        }),
      ]);

      const supplierScopes = supplierMemberships.flatMap((membership) =>
        membership.roles.map(({ role }) => ({
          key: role.key,
          scope: "SUPPLIER" as const,
          supplierId: membership.supplierId,
          permissions: role.rolePermissions.map(({ permission }) => permission.key),
        })),
      );
      const activeSupplierIds = new Set(supplierMemberships.map(({ supplierId }) => supplierId));
      const effectiveBranchMemberships = branchMemberships.filter(({ supplierId }) =>
        activeSupplierIds.has(supplierId),
      );
      const branchScopes = effectiveBranchMemberships.map(({ supplierId, branchId, role }) => ({
        key: role.key,
        scope: "BRANCH" as const,
        supplierId,
        branchId,
        permissions: role.rolePermissions.map(({ permission }) => permission.key),
      }));
      const globalPermissions = assignments.flatMap(({ role }) =>
        role.rolePermissions.map(({ permission }) => permission.key),
      );
      const scopedPermissions = [
        ...supplierScopes.flatMap((role) =>
          role.permissions.map((permission) => ({
            permission,
            scope: role.scope,
            supplierId: role.supplierId,
          })),
        ),
        ...branchScopes.flatMap((role) =>
          role.permissions.map((permission) => ({
            permission,
            scope: role.scope,
            supplierId: role.supplierId,
            branchId: role.branchId,
          })),
        ),
      ];
      return {
        roles: [
          ...assignments.map(({ roleScope, role }) => ({ key: role.key, scope: roleScope })),
          ...supplierScopes.map(({ key, scope, supplierId }) => ({ key, scope, supplierId })),
          ...branchScopes.map(({ key, scope, supplierId, branchId }) => ({
            key,
            scope,
            supplierId,
            branchId,
          })),
        ],
        permissions: [
          ...new Set([
            ...globalPermissions,
            ...scopedPermissions.map(({ permission }) => permission),
          ]),
        ].sort(),
        scopedPermissions,
      };
    });
  }

  async membershipsFor(userId: string) {
    return this.database.withIdentity(userId, async (transaction) => {
      const [suppliers, branches] = await Promise.all([
        transaction.supplierMember.findMany({
          where: { userId },
          select: {
            id: true,
            supplierId: true,
            status: true,
            createdAt: true,
            revokedAt: true,
            supplier: { select: { name: true, status: true } },
            roles: { select: { role: { select: { key: true } } } },
          },
        }),
        transaction.branchMember.findMany({
          where: { userId },
          select: {
            id: true,
            supplierId: true,
            branchId: true,
            status: true,
            createdAt: true,
            revokedAt: true,
            role: { select: { key: true } },
            branch: { select: { name: true, status: true } },
          },
        }),
      ]);
      const supplierById = new Map(
        suppliers.map((membership) => [membership.supplierId, membership]),
      );
      const effectiveBranches = branches.map((membership) => {
        const supplierMembership = supplierById.get(membership.supplierId);
        let effectiveStatus = membership.status;
        if (effectiveStatus === "ACTIVE") {
          if (!supplierMembership) effectiveStatus = "REVOKED";
          else if (supplierMembership.status !== "ACTIVE")
            effectiveStatus = supplierMembership.status;
          else if (!supplierMembership.supplier) effectiveStatus = "SUSPENDED";
          else if (supplierMembership.supplier.status === "SUSPENDED")
            effectiveStatus = "SUSPENDED";
          else if (supplierMembership.supplier.status === "PENDING_VERIFICATION")
            effectiveStatus = "PENDING";
          else if (!membership.branch) effectiveStatus = "SUSPENDED";
          else if (membership.branch.status === "SUSPENDED") effectiveStatus = "SUSPENDED";
        }
        return {
          ...membership,
          effectiveStatus,
          revokedAt: membership.revokedAt ?? supplierMembership?.revokedAt ?? null,
        };
      });
      return { suppliers, branches: effectiveBranches };
    });
  }

  private metadataName(
    metadata: Readonly<Record<string, unknown>>,
    key: string,
    fallback: string,
  ): string {
    const value = metadata[key];
    if (typeof value !== "string") return fallback;
    const normalized = value.trim().slice(0, 80);
    return normalized.length ? normalized : fallback;
  }
}
