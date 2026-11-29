import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import {
  CatalogController,
  SupplierAdministrationController,
  SuppliersController,
} from "./suppliers.controller.js";
import { SuppliersService } from "./suppliers.service.js";

@Module({
  imports: [AuthModule],
  controllers: [SuppliersController, SupplierAdministrationController, CatalogController],
  providers: [SuppliersService],
})
export class SuppliersModule {}
