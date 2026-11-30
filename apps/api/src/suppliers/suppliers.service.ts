import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service.js";
import { PrivateDocumentStorageService } from "./private-document-storage.service.js";
import { ComplianceMalwareScannerService } from "./compliance-malware-scanner.service.js";
import type {
  BranchDto,
  BranchScheduleOverrideDto,
  BranchServiceAreaDto,
  CreateComplianceRequirementDto,
  CreateComplianceRecordDto,
  CreateProductDto,
  SetBranchOperatingHoursDto,
  SetBranchProductListingDto,
  UpdateComplianceRecordDto,
  UpdateBranchDto,
  UpdateSupplierApplicationDto,
  UpdateComplianceRequirementDto,
} from "./dto/supplier.dto.js";

type QueryResult<T> = T[];
type RequestOptions = { requestId: string };
type ComplianceUpload = {
  readonly buffer: Buffer;
  readonly mimetype: string;
  readonly size: number;
};

const MAX_COMPLIANCE_DOCUMENT_SIZE = 4 * 1024 * 1024;

function detectedContentType(
  file: ComplianceUpload,
): "application/pdf" | "image/jpeg" | "image/png" | null {
  if (file.buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (
    file.buffer.length >= 3 &&
    file.buffer[0] === 0xff &&
    file.buffer[1] === 0xd8 &&
    file.buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return "image/png";
  }
  return null;
}

function documentExtension(contentType: string): string {
  switch (contentType) {
    case "application/pdf":
      return "pdf";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    default:
      throw new BadRequestException("Only PDF, JPEG, and PNG files are accepted.");
  }
}

function mapDatabaseError(error: unknown): never {
  if (typeof error !== "object" || error === null) throw error;
  const record = error as {
    code?: unknown;
    meta?: {
      code?: unknown;
      driverAdapterError?: { cause?: { code?: unknown; originalCode?: unknown } };
    };
  };
  const code = String(
    record.meta?.code ??
      record.meta?.driverAdapterError?.cause?.originalCode ??
      record.meta?.driverAdapterError?.cause?.code ??
      record.code ??
      "",
  );
  if (code === "P0002") throw new NotFoundException("The requested record was not found.");
  if (code === "42501")
    throw new ForbiddenException("You do not have permission to perform this action.");
  if (["55000", "23505"].includes(code)) {
    throw new ConflictException(
      "The requested operation conflicts with the current workflow state.",
    );
  }
  if (["22023", "23514"].includes(code)) {
    throw new BadRequestException("The submitted data or workflow state is not valid.");
  }
  throw error;
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly documentStorage: PrivateDocumentStorageService,
    private readonly malwareScanner: ComplianceMalwareScannerService,
  ) {}

  private async query<T>(
    userId: string,
    sql: string,
    ...values: unknown[]
  ): Promise<QueryResult<T>> {
    try {
      return await this.database.withIdentity(userId, (transaction) =>
        transaction.$queryRawUnsafe<QueryResult<T>>(sql, ...values),
      );
    } catch (error) {
      mapDatabaseError(error);
    }
  }

  async listMyApplications(userId: string) {
    return this.query(
      userId,
      `SELECT s.id, s.name, s.legal_name AS "legalName", s.status,
              s.application_status AS "applicationStatus", s.submitted_at AS "submittedAt",
              s.reviewed_at AS "reviewedAt", s.review_reason AS "reviewReason"
         FROM public.suppliers s
         JOIN public.supplier_members sm ON sm.supplier_id = s.id
        WHERE sm.user_id = $1::uuid AND sm.status = 'ACTIVE'
        ORDER BY s.created_at DESC LIMIT 50`,
      userId,
    );
  }

  async getApplication(userId: string, supplierId: string) {
    const rows = await this.query(
      userId,
      `SELECT id, name, legal_name AS "legalName", contact_email AS "contactEmail",
              contact_phone AS "contactPhone", registered_address AS "registeredAddress",
              status, application_status AS "applicationStatus", submitted_at AS "submittedAt",
              reviewed_at AS "reviewedAt", review_reason AS "reviewReason"
         FROM public.suppliers WHERE id = $1::uuid`,
      supplierId,
    );
    if (!rows[0]) throw new NotFoundException("Supplier application was not found.");
    return rows[0];
  }

  async createApplication(userId: string, name: string, { requestId }: RequestOptions) {
    const rows = await this.query<{ id: string }>(
      userId,
      "SELECT public.aelpg_create_supplier_application($1, $2) AS id",
      name,
      requestId,
    );
    return { id: rows[0]?.id, applicationStatus: "DRAFT" as const };
  }

  async updateApplication(
    userId: string,
    supplierId: string,
    input: UpdateSupplierApplicationDto,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_update_supplier_application($1::uuid, $2, $3, $4, $5, $6, $7)",
      supplierId,
      input.name,
      input.legalName,
      input.contactEmail,
      input.contactPhone ?? null,
      input.registeredAddress,
      requestId,
    );
    return this.getApplication(userId, supplierId);
  }

  async submitApplication(userId: string, supplierId: string, { requestId }: RequestOptions) {
    await this.query(
      userId,
      "SELECT public.aelpg_submit_supplier_application($1::uuid, $2)",
      supplierId,
      requestId,
    );
    return this.getApplication(userId, supplierId);
  }

  async listReviewQueue(userId: string, status?: string) {
    return this.query(
      userId,
      `SELECT s.id, s.name, s.legal_name AS "legalName", s.contact_email AS "contactEmail",
              s.contact_phone AS "contactPhone", s.registered_address AS "registeredAddress",
              s.application_status AS "applicationStatus", s.submitted_at AS "submittedAt",
              s.review_reason AS "reviewReason", s.created_at AS "createdAt"
         FROM public.suppliers s
        WHERE ($1::text IS NULL OR s.application_status::text = $1)
        ORDER BY s.submitted_at NULLS LAST, s.created_at LIMIT 100`,
      status ?? null,
    );
  }

  async reviewApplication(
    userId: string,
    supplierId: string,
    decision: string,
    reason: string,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_review_supplier_application($1::uuid, $2, $3, $4)",
      supplierId,
      decision,
      reason,
      requestId,
    );
    return this.getApplication(userId, supplierId);
  }

  async listBranches(userId: string, supplierId: string) {
    return this.query(
      userId,
      `SELECT id, supplier_id AS "supplierId", name, address_line AS "addressLine",
              barangay, city, province, postal_code AS "postalCode",
              phone_number AS "phoneNumber", status
         FROM public.branches WHERE supplier_id = $1::uuid ORDER BY name LIMIT 200`,
      supplierId,
    );
  }

  async listBranchOperations(userId: string, supplierId: string) {
    return this.query(
      userId,
      `SELECT b.id AS "branchId",
              coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                  'dayOfWeek', hours.day_of_week,
                  'opensAt', CASE WHEN hours.opens_at IS NULL THEN NULL ELSE to_char(hours.opens_at, 'HH24:MI') END,
                  'closesAt', CASE WHEN hours.closes_at IS NULL THEN NULL ELSE to_char(hours.closes_at, 'HH24:MI') END,
                  'isClosed', hours.is_closed
                ) ORDER BY hours.day_of_week)
                  FROM public.branch_operating_hours hours
                 WHERE hours.supplier_id=b.supplier_id AND hours.branch_id=b.id
              ), '[]'::jsonb) AS hours,
              coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                  'id', override.id, 'date', override.override_date::text,
                  'opensAt', CASE WHEN override.opens_at IS NULL THEN NULL ELSE to_char(override.opens_at, 'HH24:MI') END,
                  'closesAt', CASE WHEN override.closes_at IS NULL THEN NULL ELSE to_char(override.closes_at, 'HH24:MI') END,
                  'isClosed', override.is_closed, 'reason', override.reason
                ) ORDER BY override.override_date)
                  FROM public.branch_schedule_overrides override
                 WHERE override.supplier_id=b.supplier_id AND override.branch_id=b.id
                   AND override.override_date >= CURRENT_DATE
              ), '[]'::jsonb) AS "scheduleOverrides",
              coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                  'id', area.id, 'name', area.name,
                  'geojson', ST_AsGeoJSON(area.area::geometry)::json,
                  'isActive', area.is_active
                ) ORDER BY area.name)
                  FROM public.branch_service_areas area
                 WHERE area.supplier_id=b.supplier_id AND area.branch_id=b.id
              ), '[]'::jsonb) AS "serviceAreas",
              CASE WHEN public.aelpg_has_supplier_permission('catalog.manage', b.supplier_id) THEN
                coalesce((
                  SELECT jsonb_agg(jsonb_build_object(
                    'productId', listing.product_id, 'sku', product.sku,
                    'brand', product.brand, 'displayName', product.display_name,
                    'capacityKg', product.capacity_kg::text, 'isActive', listing.is_active,
                    'unitPrice', listing.unit_price::text,
                    'exchangeRequired', listing.exchange_required,
                    'emptyCylinderDiscount', listing.empty_cylinder_discount::text,
                    'exchangeNotes', listing.exchange_notes,
                    'priceHistory', coalesce((
                      SELECT jsonb_agg(jsonb_build_object(
                        'previousPrice', history.previous_price::text,
                        'newPrice', history.new_price::text,
                        'currency', history.currency,
                        'createdAt', history.created_at
                      ) ORDER BY history.created_at DESC)
                      FROM (
                        SELECT previous_price, new_price, currency, created_at
                          FROM public.branch_product_price_history
                         WHERE supplier_id=listing.supplier_id AND branch_id=listing.branch_id
                           AND product_id=listing.product_id
                         ORDER BY created_at DESC LIMIT 5
                      ) history
                    ), '[]'::jsonb)
                  ) ORDER BY product.brand, product.display_name)
                    FROM public.branch_products listing
                    JOIN public.products product ON product.id=listing.product_id
                   WHERE listing.supplier_id=b.supplier_id AND listing.branch_id=b.id
                ), '[]'::jsonb)
              ELSE '[]'::jsonb END AS products
         FROM public.branches b
        WHERE b.supplier_id=$1::uuid
        ORDER BY b.name LIMIT 200`,
      supplierId,
    );
  }

  async getBranch(userId: string, supplierId: string, branchId: string) {
    const rows = await this.query(
      userId,
      `SELECT id, supplier_id AS "supplierId", name, address_line AS "addressLine",
              barangay, city, province, postal_code AS "postalCode",
              phone_number AS "phoneNumber", status
         FROM public.branches WHERE supplier_id = $1::uuid AND id = $2::uuid`,
      supplierId,
      branchId,
    );
    if (!rows[0]) throw new NotFoundException("Branch was not found.");
    return rows[0];
  }

  async createBranch(
    userId: string,
    supplierId: string,
    input: BranchDto,
    { requestId }: RequestOptions,
  ) {
    const rows = await this.query<{ id: string }>(
      userId,
      "SELECT public.aelpg_create_branch($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9) AS id",
      supplierId,
      input.name,
      input.addressLine,
      input.barangay ?? null,
      input.city,
      input.province,
      input.postalCode ?? null,
      input.phoneNumber ?? null,
      requestId,
    );
    return { id: rows[0]?.id };
  }

  async updateBranch(
    userId: string,
    supplierId: string,
    branchId: string,
    input: UpdateBranchDto,
    { requestId }: RequestOptions,
  ) {
    const rows = await this.query<{ branch: Record<string, unknown> }>(
      userId,
      `SELECT public.aelpg_update_branch(
        $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11
      ) AS branch`,
      supplierId,
      branchId,
      input.name,
      input.addressLine,
      input.barangay ?? null,
      input.city,
      input.province,
      input.postalCode ?? null,
      input.phoneNumber ?? null,
      input.status,
      requestId,
    );
    return rows[0]?.branch;
  }

  async listBranchOperatingHours(userId: string, supplierId: string, branchId: string) {
    return this.query(
      userId,
      `SELECT day_of_week AS "dayOfWeek", opens_at::text AS "opensAt",
              closes_at::text AS "closesAt", is_closed AS "isClosed"
         FROM public.branch_operating_hours
        WHERE supplier_id=$1::uuid AND branch_id=$2::uuid
        ORDER BY day_of_week`,
      supplierId,
      branchId,
    );
  }

  async setBranchOperatingHours(
    userId: string,
    supplierId: string,
    branchId: string,
    input: SetBranchOperatingHoursDto,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_set_branch_operating_hours($1::uuid,$2::uuid,$3::jsonb,$4)",
      supplierId,
      branchId,
      JSON.stringify(input.hours),
      requestId,
    );
    return this.listBranchOperatingHours(userId, supplierId, branchId);
  }

  async listBranchScheduleOverrides(userId: string, supplierId: string, branchId: string) {
    return this.query(
      userId,
      `SELECT id, override_date AS date, opens_at::text AS "opensAt",
              closes_at::text AS "closesAt", is_closed AS "isClosed", reason
         FROM public.branch_schedule_overrides
        WHERE supplier_id=$1::uuid AND branch_id=$2::uuid
          AND override_date >= CURRENT_DATE
        ORDER BY override_date LIMIT 100`,
      supplierId,
      branchId,
    );
  }

  async setBranchScheduleOverride(
    userId: string,
    supplierId: string,
    branchId: string,
    input: BranchScheduleOverrideDto,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      `SELECT public.aelpg_set_branch_schedule_override(
        $1::uuid,$2::uuid,$3::date,$4::time,$5::time,$6::boolean,$7,$8
      )`,
      supplierId,
      branchId,
      input.date,
      input.isClosed ? null : input.opensAt,
      input.isClosed ? null : input.closesAt,
      input.isClosed,
      input.reason,
      requestId,
    );
    return this.listBranchScheduleOverrides(userId, supplierId, branchId);
  }

  async listBranchServiceAreas(userId: string, supplierId: string, branchId: string) {
    return this.query(
      userId,
      `SELECT id, name, ST_AsGeoJSON(area::geometry)::json AS geojson,
              is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
         FROM public.branch_service_areas
        WHERE supplier_id=$1::uuid AND branch_id=$2::uuid
        ORDER BY name LIMIT 100`,
      supplierId,
      branchId,
    );
  }

  async setBranchServiceArea(
    userId: string,
    supplierId: string,
    branchId: string,
    input: BranchServiceAreaDto,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_set_branch_service_area($1::uuid,$2::uuid,$3,$4::jsonb,$5,$6)",
      supplierId,
      branchId,
      input.name,
      JSON.stringify(input.geojson),
      input.isActive,
      requestId,
    );
    return this.listBranchServiceAreas(userId, supplierId, branchId);
  }

  async listBranchProducts(userId: string, supplierId: string, branchId: string) {
    return this.query(
      userId,
      `SELECT bp.product_id AS "productId", p.sku, p.brand,
              p.display_name AS "displayName", p.capacity_kg AS "capacityKg",
              bp.is_active AS "isActive", bp.unit_price::text AS "unitPrice",
              bp.exchange_required AS "exchangeRequired",
              bp.empty_cylinder_discount::text AS "emptyCylinderDiscount",
              bp.exchange_notes AS "exchangeNotes", bp.updated_at AS "updatedAt"
         FROM public.branch_products bp
         JOIN public.products p ON p.id=bp.product_id
        WHERE bp.supplier_id=$1::uuid AND bp.branch_id=$2::uuid
        ORDER BY p.brand,p.capacity_kg,p.display_name LIMIT 200`,
      supplierId,
      branchId,
    );
  }

  async setBranchProductListing(
    userId: string,
    supplierId: string,
    branchId: string,
    productId: string,
    input: SetBranchProductListingDto,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      `SELECT public.aelpg_set_branch_product_listing(
        $1::uuid,$2::uuid,$3::uuid,$4,$5::numeric,$6,$7::numeric,$8,$9
      )`,
      supplierId,
      branchId,
      productId,
      input.isActive,
      input.unitPrice,
      input.exchangeRequired,
      input.emptyCylinderDiscount,
      input.exchangeNotes ?? null,
      requestId,
    );
    return this.listBranchProducts(userId, supplierId, branchId);
  }

  async listBranchProductPriceHistory(
    userId: string,
    supplierId: string,
    branchId: string,
    productId: string,
  ) {
    return this.query(
      userId,
      `SELECT id, previous_price::text AS "previousPrice", new_price::text AS "newPrice",
              currency, created_at AS "createdAt"
         FROM public.branch_product_price_history
        WHERE supplier_id=$1::uuid AND branch_id=$2::uuid AND product_id=$3::uuid
        ORDER BY created_at DESC LIMIT 100`,
      supplierId,
      branchId,
      productId,
    );
  }

  async listComplianceRequirements(userId: string, activeOnly = true) {
    return this.query(
      userId,
      `SELECT id, code, display_name AS "displayName", description,
              is_required AS "isRequired", is_active AS "isActive"
         FROM public.compliance_requirements
        WHERE ($1::boolean IS FALSE OR is_active)
        ORDER BY is_required DESC, display_name LIMIT 200`,
      activeOnly,
    );
  }

  async createComplianceRequirement(
    userId: string,
    input: CreateComplianceRequirementDto,
    { requestId }: RequestOptions,
  ) {
    const rows = await this.query<{ id: string }>(
      userId,
      "SELECT public.aelpg_create_compliance_requirement($1,$2,$3,$4,$5) AS id",
      input.code,
      input.displayName,
      input.description ?? null,
      input.isRequired,
      requestId,
    );
    return { id: rows[0]?.id };
  }

  async updateComplianceRequirement(
    userId: string,
    requirementId: string,
    input: UpdateComplianceRequirementDto,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_update_compliance_requirement($1::uuid,$2,$3,$4,$5,$6)",
      requirementId,
      input.displayName,
      input.description ?? null,
      input.isRequired,
      input.isActive,
      requestId,
    );
    const rows = await this.query(
      userId,
      `SELECT id, code, display_name AS "displayName", description,
              is_required AS "isRequired", is_active AS "isActive"
         FROM public.compliance_requirements WHERE id=$1::uuid`,
      requirementId,
    );
    return rows[0];
  }

  async getOperationalEligibility(userId: string, supplierId: string) {
    const rows = await this.query(
      userId,
      `SELECT s.id, s.status, s.application_status AS "applicationStatus",
              s.status='ACTIVE' AND s.application_status='APPROVED'
              AND NOT EXISTS (
                SELECT 1 FROM public.compliance_requirements requirement
                 WHERE requirement.is_active AND requirement.is_required
                   AND NOT EXISTS (
                     SELECT 1 FROM public.compliance_records record
                      WHERE record.supplier_id=s.id AND record.category=requirement.code
                        AND record.status='VERIFIED'
                        AND (record.expires_at IS NULL OR record.expires_at >= CURRENT_DATE)
                        AND EXISTS (
                          SELECT 1 FROM public.compliance_documents document
                           WHERE document.compliance_record_id=record.id
                             AND document.status='VERIFIED' AND document.scan_status='CLEAN'
                        )
                   )
              ) AS "operationallyEligible",
              coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                  'code', requirement.code, 'displayName', requirement.display_name
                ) ORDER BY requirement.display_name)
                  FROM public.compliance_requirements requirement
                 WHERE requirement.is_active AND requirement.is_required
                   AND NOT EXISTS (
                     SELECT 1 FROM public.compliance_records record
                      WHERE record.supplier_id=s.id AND record.category=requirement.code
                        AND record.status='VERIFIED'
                        AND (record.expires_at IS NULL OR record.expires_at >= CURRENT_DATE)
                        AND EXISTS (
                          SELECT 1 FROM public.compliance_documents document
                           WHERE document.compliance_record_id=record.id
                             AND document.status='VERIFIED' AND document.scan_status='CLEAN'
                        )
                   )
              ), '[]'::jsonb) AS "missingRequirements"
         FROM public.suppliers s WHERE s.id=$1::uuid`,
      supplierId,
    );
    if (!rows[0]) throw new NotFoundException("Supplier was not found.");
    return rows[0];
  }

  async listComplianceRecords(userId: string, supplierId: string) {
    return this.query(
      userId,
      `SELECT id, supplier_id AS "supplierId", category, display_name AS "displayName",
              reference_number AS "referenceNumber", issued_at AS "issuedAt",
              expires_at AS "expiresAt", status, review_note AS "reviewNote",
              reviewed_at AS "reviewedAt"
         FROM public.compliance_records WHERE supplier_id = $1::uuid
        ORDER BY expires_at NULLS LAST, display_name LIMIT 200`,
      supplierId,
    );
  }

  async createComplianceRecord(
    userId: string,
    supplierId: string,
    input: CreateComplianceRecordDto,
    { requestId }: RequestOptions,
  ) {
    const rows = await this.query<{ id: string }>(
      userId,
      "SELECT public.aelpg_create_compliance_record($1::uuid, $2, $3, $4, $5::date, $6::date, $7) AS id",
      supplierId,
      input.category,
      input.displayName,
      input.referenceNumber ?? null,
      input.issuedAt ?? null,
      input.expiresAt ?? null,
      requestId,
    );
    return { id: rows[0]?.id, status: "PENDING" as const };
  }

  async updateComplianceRecord(
    userId: string,
    supplierId: string,
    recordId: string,
    input: UpdateComplianceRecordDto,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_update_compliance_record($1::uuid, $2::uuid, $3, $4, $5, $6::date, $7::date, $8)",
      supplierId,
      recordId,
      input.category,
      input.displayName,
      input.referenceNumber ?? null,
      input.issuedAt ?? null,
      input.expiresAt ?? null,
      requestId,
    );
    return this.listComplianceRecords(userId, supplierId);
  }

  async reviewComplianceRecord(
    userId: string,
    supplierId: string,
    recordId: string,
    decision: string,
    note: string,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_review_compliance_record($1::uuid, $2::uuid, $3, $4, $5)",
      supplierId,
      recordId,
      decision,
      note,
      requestId,
    );
    return this.listComplianceRecords(userId, supplierId);
  }

  async listComplianceDocuments(userId: string, supplierId: string, recordId: string) {
    return this.query(
      userId,
      `SELECT id, content_type AS "contentType", size_bytes::int AS "sizeBytes", status,
              scan_status AS "scanStatus", scanned_at AS "scannedAt",
              review_note AS "reviewNote", created_at AS "createdAt", reviewed_at AS "reviewedAt"
         FROM public.compliance_documents
        WHERE supplier_id = $1::uuid AND compliance_record_id = $2::uuid
        ORDER BY created_at DESC LIMIT 20`,
      supplierId,
      recordId,
    );
  }

  async listAllComplianceDocuments(userId: string, supplierId: string) {
    return this.query(
      userId,
      `SELECT id, compliance_record_id AS "complianceRecordId",
              content_type AS "contentType", size_bytes::int AS "sizeBytes", status,
              scan_status AS "scanStatus", scanned_at AS "scannedAt",
              review_note AS "reviewNote", created_at AS "createdAt", reviewed_at AS "reviewedAt"
         FROM public.compliance_documents
        WHERE supplier_id = $1::uuid
        ORDER BY created_at DESC LIMIT 200`,
      supplierId,
    );
  }

  async uploadComplianceDocument(
    userId: string,
    supplierId: string,
    recordId: string,
    file: ComplianceUpload | undefined,
    { requestId }: RequestOptions,
  ) {
    if (
      !file ||
      !Buffer.isBuffer(file.buffer) ||
      file.buffer.length < 1 ||
      file.buffer.length > MAX_COMPLIANCE_DOCUMENT_SIZE ||
      file.size !== file.buffer.length
    ) {
      throw new BadRequestException("Choose a PDF, JPEG, or PNG file up to 4 MiB.");
    }
    const contentType = detectedContentType(file);
    if (!contentType || contentType !== file.mimetype) {
      throw new BadRequestException("The selected file type does not match its contents.");
    }

    const documentId = randomUUID();
    const storageKey = `quarantine/${supplierId}/${recordId}/${documentId}.${documentExtension(contentType)}`;
    const sha256 = createHash("sha256").update(file.buffer).digest("hex");
    await this.documentStorage.upload(storageKey, file.buffer, contentType);
    try {
      await this.query(
        userId,
        `SELECT public.aelpg_register_compliance_document(
          $1::uuid, $2::uuid, $3::uuid, $4, $5, $6::bigint, $7, $8
        ) AS id`,
        documentId,
        supplierId,
        recordId,
        storageKey,
        contentType,
        file.buffer.length,
        sha256,
        requestId,
      );
    } catch (error) {
      try {
        await this.documentStorage.remove(storageKey);
      } catch {
        throw new ServiceUnavailableException(
          "The document could not be recorded and storage cleanup needs operator attention.",
        );
      }
      throw error;
    }
    try {
      await this.query(
        userId,
        "SELECT public.aelpg_begin_compliance_scan($1::uuid,$2::uuid,$3,$4)",
        supplierId,
        documentId,
        sha256,
        requestId,
      );
    } catch {
      throw new ServiceUnavailableException(
        "The document remains quarantined because its scan could not be started.",
      );
    }

    let scanStatus: Awaited<ReturnType<ComplianceMalwareScannerService["scan"]>>;
    try {
      // Read back the immutable private object and bind scanning to the bytes that were stored.
      const storedBuffer = await this.documentStorage.download(storageKey);
      const storedHash = createHash("sha256").update(storedBuffer).digest("hex");
      scanStatus =
        storedBuffer.length === file.buffer.length && storedHash === sha256
          ? await this.malwareScanner.scan(storedBuffer)
          : "FAILED";
    } catch {
      scanStatus = "FAILED";
    }
    try {
      await this.query(
        userId,
        `SELECT public.aelpg_record_compliance_scan(
          $1::uuid, $2::uuid, $3, $4, 'clamav', $5
        )`,
        supplierId,
        documentId,
        sha256,
        scanStatus,
        requestId,
      );
    } catch {
      throw new ServiceUnavailableException(
        "The document remains quarantined because its scan result could not be recorded.",
      );
    }
    return {
      id: documentId,
      contentType,
      sizeBytes: file.buffer.length,
      status: "PENDING" as const,
      scanStatus,
    };
  }

  async downloadComplianceDocument(
    userId: string,
    supplierId: string,
    recordId: string,
    documentId: string,
  ) {
    const rows = await this.query<{ storageKey: string; contentType: string }>(
      userId,
      `SELECT storage_key AS "storageKey", content_type AS "contentType"
         FROM public.compliance_documents
        WHERE supplier_id = $1::uuid AND compliance_record_id = $2::uuid AND id = $3::uuid
          AND scan_status='CLEAN' AND status <> 'REVOKED'`,
      supplierId,
      recordId,
      documentId,
    );
    const document = rows[0];
    if (!document) throw new NotFoundException("Compliance document was not found.");
    const buffer = await this.documentStorage.download(document.storageKey);
    return { buffer, contentType: document.contentType };
  }

  async reviewComplianceDocument(
    userId: string,
    supplierId: string,
    recordId: string,
    documentId: string,
    decision: string,
    note: string,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_review_compliance_document($1::uuid,$2::uuid,$3::uuid,$4,$5,$6)",
      supplierId,
      recordId,
      documentId,
      decision,
      note,
      requestId,
    );
    return this.listComplianceDocuments(userId, supplierId, recordId);
  }

  async listProducts(userId: string) {
    return this.query(
      userId,
      `SELECT id, sku, brand, display_name AS "displayName", capacity_kg AS "capacityKg", status
         FROM public.products WHERE status = 'ACTIVE' ORDER BY brand, capacity_kg, display_name LIMIT 200`,
    );
  }

  async listSupplierCatalog(userId: string, supplierId: string) {
    return this.query(
      userId,
      `SELECT p.id, p.sku, p.brand, p.display_name AS "displayName",
              p.capacity_kg AS "capacityKg", p.status, sp.is_active AS "isActive"
         FROM public.supplier_products sp
         JOIN public.products p ON p.id = sp.product_id
        WHERE sp.supplier_id = $1::uuid ORDER BY p.brand, p.capacity_kg, p.display_name LIMIT 200`,
      supplierId,
    );
  }

  async setSupplierProduct(
    userId: string,
    supplierId: string,
    productId: string,
    isActive: boolean,
    { requestId }: RequestOptions,
  ) {
    await this.query(
      userId,
      "SELECT public.aelpg_set_supplier_product($1::uuid, $2::uuid, $3, $4)",
      supplierId,
      productId,
      isActive,
      requestId,
    );
    return this.listSupplierCatalog(userId, supplierId);
  }

  async createProduct(userId: string, input: CreateProductDto, { requestId }: RequestOptions) {
    const rows = await this.query<{ id: string }>(
      userId,
      "SELECT public.aelpg_create_product($1, $2, $3, $4::numeric, $5) AS id",
      input.sku,
      input.brand,
      input.displayName,
      input.capacityKg,
      requestId,
    );
    return { id: rows[0]?.id };
  }
}
