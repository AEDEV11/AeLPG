import { SetMetadata } from "@nestjs/common";

export const PERMISSION_METADATA = "aelpg:required-permission";

export interface PermissionRequirement {
  permission: string;
  supplierParam?: string;
  branchParam?: string;
}

export const RequirePermission = (
  permission: string,
  scope: Omit<PermissionRequirement, "permission"> = {},
) => SetMetadata(PERMISSION_METADATA, { permission, ...scope } satisfies PermissionRequirement);
