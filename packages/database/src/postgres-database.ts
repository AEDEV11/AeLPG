import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../prisma/generated/client/client.js";
import type { Prisma } from "../prisma/generated/client/client.js";
import { Pool } from "pg";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class AelpgDatabase {
  readonly client: PrismaClient;

  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: 10,
      connectionTimeoutMillis: 1_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 1_500,
      application_name: "aelpg-api",
    });
    this.client = new PrismaClient({
      adapter: new PrismaPg(this.pool),
    });
  }

  async checkConnection(): Promise<void> {
    await this.client.$queryRawUnsafe("SELECT 1");
  }

  async withIdentity<T>(
    userId: string,
    operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (!UUID_PATTERN.test(userId)) {
      throw new TypeError("A verified UUID identity is required for a tenant-scoped transaction.");
    }

    return this.client.$transaction(async (transaction) => {
      await transaction.$queryRawUnsafe("SELECT set_config('aelpg.user_id', $1, true)", userId);
      return operation(transaction);
    });
  }

  async disconnect(): Promise<void> {
    await this.client.$disconnect();
    await this.pool.end();
  }
}
