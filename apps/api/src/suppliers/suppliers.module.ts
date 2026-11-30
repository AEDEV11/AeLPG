import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import {
  CatalogController,
  SupplierAdministrationController,
  SuppliersController,
} from "./suppliers.controller.js";
import { SuppliersService } from "./suppliers.service.js";
import { PrivateDocumentStorageService } from "./private-document-storage.service.js";
import { ComplianceMalwareScannerService } from "./compliance-malware-scanner.service.js";

@Module({
  imports: [AuthModule],
  controllers: [SuppliersController, SupplierAdministrationController, CatalogController],
  providers: [PrivateDocumentStorageService, ComplianceMalwareScannerService, SuppliersService],
})
export class SuppliersModule {}
