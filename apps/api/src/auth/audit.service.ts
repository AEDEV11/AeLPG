import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service.js";

@Injectable()
export class AuditService {
  constructor(private readonly database: DatabaseService) {}

  async recordDenied(input: {
    actorId: string;
    action:
      | "authorization.permission_denied"
      | "authorization.mfa_denied"
      | "authorization.operation_denied";
    detail?: string;
    requestId?: string;
    supplierId?: string;
  }): Promise<void> {
    await this.database.withIdentity(input.actorId, async (transaction) => {
      await transaction.$queryRawUnsafe(
        "SELECT public.aelpg_record_authz_denial($1, $2, $3, $4::uuid) AS recorded",
        input.action,
        input.detail ?? null,
        input.requestId ?? null,
        input.supplierId ?? null,
      );
    });
  }
}
