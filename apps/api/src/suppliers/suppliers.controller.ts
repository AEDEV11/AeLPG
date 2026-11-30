import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { randomUUID } from "node:crypto";
import type { AuthenticatedIdentity, AuthenticatedRequest } from "../auth/auth.types.js";
import { CurrentIdentity } from "../auth/decorators/current-identity.decorator.js";
import { RequirePermission } from "../auth/decorators/require-permission.decorator.js";
import { ActiveAccountGuard } from "../auth/guards/active-account.guard.js";
import { AdminMfaGuard } from "../auth/guards/admin-mfa.guard.js";
import { AuthenticationGuard } from "../auth/guards/authentication.guard.js";
import { PermissionGuard } from "../auth/guards/permission.guard.js";
import {
  BranchScheduleOverrideDto,
  BranchServiceAreaDto,
  BranchDto,
  CreateComplianceRequirementDto,
  CreateComplianceRecordDto,
  CreateProductDto,
  CreateSupplierApplicationDto,
  ReviewComplianceRecordDto,
  ReviewComplianceDocumentDto,
  ReviewSupplierApplicationDto,
  SetSupplierProductDto,
  SetBranchOperatingHoursDto,
  SetBranchProductListingDto,
  UpdateBranchDto,
  UpdateComplianceRecordDto,
  UpdateComplianceRequirementDto,
  UpdateSupplierApplicationDto,
} from "./dto/supplier.dto.js";
import { SuppliersService } from "./suppliers.service.js";

function requestOptions(request: AuthenticatedRequest) {
  return { requestId: request.requestId ?? randomUUID() };
}

function complianceDocumentFile(buffer: Buffer, contentType: string) {
  const extension =
    contentType === "application/pdf" ? "pdf" : contentType === "image/jpeg" ? "jpg" : "png";
  return new StreamableFile(buffer, {
    type: contentType,
    disposition: `attachment; filename="compliance-document.${extension}"`,
  });
}

@ApiTags("Supplier operations")
@ApiBearerAuth()
@Controller("suppliers")
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get("applications")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  listMyApplications(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.suppliers.listMyApplications(identity.userId);
  }

  @Post("applications")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  @HttpCode(HttpStatus.CREATED)
  createApplication(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body() input: CreateSupplierApplicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.createApplication(identity.userId, input.name, requestOptions(request));
  }

  @Get(":supplierId/application")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  getApplication(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.getApplication(identity.userId, supplierId);
  }

  @Patch(":supplierId/application")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.manage", { supplierParam: "supplierId" })
  updateApplication(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Body() input: UpdateSupplierApplicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.updateApplication(
      identity.userId,
      supplierId,
      input,
      requestOptions(request),
    );
  }

  @Post(":supplierId/application/submit")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.manage", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.OK)
  submitApplication(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.submitApplication(identity.userId, supplierId, requestOptions(request));
  }

  @Get(":supplierId/branches")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.read", { supplierParam: "supplierId" })
  listBranches(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.listBranches(identity.userId, supplierId);
  }

  @Get(":supplierId/branch-operations")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.read", { supplierParam: "supplierId" })
  listBranchOperations(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.listBranchOperations(identity.userId, supplierId);
  }

  @Post(":supplierId/branches")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.manage", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.CREATED)
  createBranch(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Body() input: BranchDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.createBranch(identity.userId, supplierId, input, requestOptions(request));
  }

  @Get(":supplierId/branches/:branchId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.read", { supplierParam: "supplierId", branchParam: "branchId" })
  getBranch(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.suppliers.getBranch(identity.userId, supplierId, branchId);
  }

  @Patch(":supplierId/branches/:branchId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  updateBranch(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Body() input: UpdateBranchDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.updateBranch(
      identity.userId,
      supplierId,
      branchId,
      input,
      requestOptions(request),
    );
  }

  @Get(":supplierId/branches/:branchId/hours")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.read", { supplierParam: "supplierId", branchParam: "branchId" })
  listBranchOperatingHours(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.suppliers.listBranchOperatingHours(identity.userId, supplierId, branchId);
  }

  @Put(":supplierId/branches/:branchId/hours")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  setBranchOperatingHours(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Body() input: SetBranchOperatingHoursDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.setBranchOperatingHours(
      identity.userId,
      supplierId,
      branchId,
      input,
      requestOptions(request),
    );
  }

  @Get(":supplierId/branches/:branchId/schedule-overrides")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.read", { supplierParam: "supplierId", branchParam: "branchId" })
  listBranchScheduleOverrides(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.suppliers.listBranchScheduleOverrides(identity.userId, supplierId, branchId);
  }

  @Post(":supplierId/branches/:branchId/schedule-overrides")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  @HttpCode(HttpStatus.OK)
  setBranchScheduleOverride(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Body() input: BranchScheduleOverrideDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.setBranchScheduleOverride(
      identity.userId,
      supplierId,
      branchId,
      input,
      requestOptions(request),
    );
  }

  @Get(":supplierId/branches/:branchId/service-areas")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.read", { supplierParam: "supplierId", branchParam: "branchId" })
  listBranchServiceAreas(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.suppliers.listBranchServiceAreas(identity.userId, supplierId, branchId);
  }

  @Put(":supplierId/branches/:branchId/service-areas")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("branch.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  setBranchServiceArea(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Body() input: BranchServiceAreaDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.setBranchServiceArea(
      identity.userId,
      supplierId,
      branchId,
      input,
      requestOptions(request),
    );
  }

  @Get(":supplierId/branches/:branchId/catalog")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("catalog.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  listBranchProducts(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
  ) {
    return this.suppliers.listBranchProducts(identity.userId, supplierId, branchId);
  }

  @Patch(":supplierId/branches/:branchId/catalog/:productId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("catalog.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  setBranchProductListing(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Body() input: SetBranchProductListingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.setBranchProductListing(
      identity.userId,
      supplierId,
      branchId,
      productId,
      input,
      requestOptions(request),
    );
  }

  @Get(":supplierId/branches/:branchId/catalog/:productId/price-history")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("catalog.manage", { supplierParam: "supplierId", branchParam: "branchId" })
  listBranchProductPriceHistory(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
  ) {
    return this.suppliers.listBranchProductPriceHistory(
      identity.userId,
      supplierId,
      branchId,
      productId,
    );
  }

  @Get(":supplierId/compliance-requirements")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  listComplianceRequirements(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.suppliers.listComplianceRequirements(identity.userId);
  }

  @Get(":supplierId/eligibility")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  getOperationalEligibility(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.getOperationalEligibility(identity.userId, supplierId);
  }

  @Get(":supplierId/compliance-records")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  listComplianceRecords(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.listComplianceRecords(identity.userId, supplierId);
  }

  @Post(":supplierId/compliance-records")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.manage", { supplierParam: "supplierId" })
  @HttpCode(HttpStatus.CREATED)
  createComplianceRecord(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Body() input: CreateComplianceRecordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.createComplianceRecord(
      identity.userId,
      supplierId,
      input,
      requestOptions(request),
    );
  }

  @Patch(":supplierId/compliance-records/:recordId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.manage", { supplierParam: "supplierId" })
  updateComplianceRecord(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @Body() input: UpdateComplianceRecordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.updateComplianceRecord(
      identity.userId,
      supplierId,
      recordId,
      input,
      requestOptions(request),
    );
  }

  @Get(":supplierId/compliance-documents")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  listAllComplianceDocuments(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.listAllComplianceDocuments(identity.userId, supplierId);
  }

  @Get(":supplierId/compliance-records/:recordId/documents")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  listComplianceDocuments(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
  ) {
    return this.suppliers.listComplianceDocuments(identity.userId, supplierId, recordId);
  }

  @Post(":supplierId/compliance-records/:recordId/documents")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.manage", { supplierParam: "supplierId" })
  @UseInterceptors(FileInterceptor("file", { limits: { files: 1, fileSize: 4 * 1024 * 1024 } }))
  @HttpCode(HttpStatus.CREATED)
  uploadComplianceDocument(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @UploadedFile()
    file: { buffer: Buffer; mimetype: string; size: number } | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.uploadComplianceDocument(
      identity.userId,
      supplierId,
      recordId,
      file,
      requestOptions(request),
    );
  }

  @Get(":supplierId/compliance-records/:recordId/documents/:documentId/content")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async downloadComplianceDocument(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
  ) {
    const document = await this.suppliers.downloadComplianceDocument(
      identity.userId,
      supplierId,
      recordId,
      documentId,
    );
    return complianceDocumentFile(document.buffer, document.contentType);
  }

  @Get(":supplierId/catalog")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("supplier.read", { supplierParam: "supplierId" })
  listSupplierCatalog(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.listSupplierCatalog(identity.userId, supplierId);
  }

  @Patch(":supplierId/catalog/:productId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, PermissionGuard)
  @RequirePermission("catalog.manage", { supplierParam: "supplierId" })
  setSupplierProduct(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Body() input: SetSupplierProductDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.setSupplierProduct(
      identity.userId,
      supplierId,
      productId,
      input.isActive,
      requestOptions(request),
    );
  }
}

@ApiTags("Supplier administration")
@ApiBearerAuth()
@Controller("admin")
export class SupplierAdministrationController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get("compliance-requirements")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.verify")
  listComplianceRequirements(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.suppliers.listComplianceRequirements(identity.userId, false);
  }

  @Post("compliance-requirements")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.verify")
  @HttpCode(HttpStatus.CREATED)
  createComplianceRequirement(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body() input: CreateComplianceRequirementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.createComplianceRequirement(
      identity.userId,
      input,
      requestOptions(request),
    );
  }

  @Patch("compliance-requirements/:requirementId")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.verify")
  updateComplianceRequirement(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("requirementId", ParseUUIDPipe) requirementId: string,
    @Body() input: UpdateComplianceRequirementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.updateComplianceRequirement(
      identity.userId,
      requirementId,
      input,
      requestOptions(request),
    );
  }

  @Get("suppliers/:supplierId/eligibility")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.read")
  getOperationalEligibility(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.getOperationalEligibility(identity.userId, supplierId);
  }

  @Get("suppliers/applications")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.read")
  listReviewQueue(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Query("status") status?: string,
  ) {
    return this.suppliers.listReviewQueue(identity.userId, status);
  }

  @Get("suppliers/:supplierId/application")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.read")
  getApplication(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.getApplication(identity.userId, supplierId);
  }

  @Get("suppliers/:supplierId/compliance-records")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.read")
  listComplianceRecords(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.listComplianceRecords(identity.userId, supplierId);
  }

  @Get("catalog/products")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("catalog.manage")
  listAdminProducts(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.suppliers.listProducts(identity.userId);
  }

  @Post("suppliers/:supplierId/review")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.verify")
  @HttpCode(HttpStatus.OK)
  reviewApplication(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Body() input: ReviewSupplierApplicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.reviewApplication(
      identity.userId,
      supplierId,
      input.decision,
      input.reason,
      requestOptions(request),
    );
  }

  @Post("suppliers/:supplierId/compliance-records/:recordId/review")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.verify")
  @HttpCode(HttpStatus.OK)
  reviewComplianceRecord(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @Body() input: ReviewComplianceRecordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.reviewComplianceRecord(
      identity.userId,
      supplierId,
      recordId,
      input.decision,
      input.note,
      requestOptions(request),
    );
  }

  @Get("suppliers/:supplierId/compliance-documents")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.read")
  listAllComplianceDocuments(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
  ) {
    return this.suppliers.listAllComplianceDocuments(identity.userId, supplierId);
  }

  @Get("suppliers/:supplierId/compliance-records/:recordId/documents")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.read")
  listComplianceDocuments(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
  ) {
    return this.suppliers.listComplianceDocuments(identity.userId, supplierId, recordId);
  }

  @Get("suppliers/:supplierId/compliance-records/:recordId/documents/:documentId/content")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.read")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async downloadComplianceDocument(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
  ) {
    const document = await this.suppliers.downloadComplianceDocument(
      identity.userId,
      supplierId,
      recordId,
      documentId,
    );
    return complianceDocumentFile(document.buffer, document.contentType);
  }

  @Post("suppliers/:supplierId/compliance-records/:recordId/documents/:documentId/review")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("supplier.verify")
  @HttpCode(HttpStatus.OK)
  reviewComplianceDocument(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Param("recordId", ParseUUIDPipe) recordId: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Body() input: ReviewComplianceDocumentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.reviewComplianceDocument(
      identity.userId,
      supplierId,
      recordId,
      documentId,
      input.decision,
      input.note,
      requestOptions(request),
    );
  }

  @Post("catalog/products")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard, AdminMfaGuard, PermissionGuard)
  @RequirePermission("catalog.manage")
  @HttpCode(HttpStatus.CREATED)
  createProduct(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body() input: CreateProductDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.suppliers.createProduct(identity.userId, input, requestOptions(request));
  }
}

@ApiTags("Product catalog")
@ApiBearerAuth()
@Controller("catalog")
export class CatalogController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get("products")
  @UseGuards(AuthenticationGuard, ActiveAccountGuard)
  listProducts(@CurrentIdentity() identity: AuthenticatedIdentity) {
    return this.suppliers.listProducts(identity.userId);
  }
}
