import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { SuppliersModule } from "./suppliers/suppliers.module.js";

@Module({
  imports: [DatabaseModule, AuthModule, HealthModule, SuppliersModule],
})
export class AppModule {}
