import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service.js";

export interface PermissionScope {
  permission: string;
  supplierId?: string;
  branchId?: string;
}

@Injectable()
export class AuthorizationService {
  constructor(private readonly database: DatabaseService) {}

  async hasPermission(userId: string, scope: PermissionScope): Promise<boolean> {
    return this.database.withIdentity(userId, async (transaction) => {
      if (scope.branchId) {
        if (!scope.supplierId) return false;
        const rows = await transaction.$queryRawUnsafe<Array<{ allowed: boolean }>>(
          "SELECT public.aelpg_has_branch_permission($1, $2::uuid, $3::uuid) AS allowed",
          scope.permission,
          scope.branchId,
          scope.supplierId,
        );
        return rows[0]?.allowed === true;
      }
      if (scope.supplierId) {
        const rows = await transaction.$queryRawUnsafe<Array<{ allowed: boolean }>>(
          "SELECT public.aelpg_has_supplier_permission($1, $2::uuid) AS allowed",
          scope.permission,
          scope.supplierId,
        );
        return rows[0]?.allowed === true;
      }
      const rows = await transaction.$queryRawUnsafe<Array<{ allowed: boolean }>>(
        "SELECT public.aelpg_has_global_permission($1) AS allowed",
        scope.permission,
      );
      return rows[0]?.allowed === true;
    });
  }
}
