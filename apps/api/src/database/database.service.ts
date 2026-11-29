import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { AelpgDatabase } from "@aelpg/database";
import { environmentSchema } from "@aelpg/validation";

@Injectable()
export class DatabaseService extends AelpgDatabase implements OnModuleDestroy {
  constructor() {
    const environment = environmentSchema.parse(process.env);
    super(environment.DATABASE_URL);
  }

  onModuleDestroy(): Promise<void> {
    return this.disconnect();
  }
}
