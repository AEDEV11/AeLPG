import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DatabaseService } from "../database/database.service.js";
import type {
  BranchDto,
  CreateComplianceRecordDto,
  CreateProductDto,
  UpdateComplianceRecordDto,
  UpdateBranchDto,
  UpdateSupplierApplicationDto,
} from "./dto/supplier.dto.js";

type QueryResult<T> = T[];
type RequestOptions = { requestId: string };

function mapDatabaseError(error: unknown): never {
  if (typeof error !== "object" || error === null) throw error;
  const record = error as { code?: unknown; meta?: { code?: unknown } };
  const code = String(record.meta?.code ?? record.code ?? "");
  if (code === "P0002") throw new NotFoundException("The requested record was not found.");
  if (code === "42501")
    throw new ForbiddenException("You do not have permission to perform this action.");
  if (["22023", "55000", "23505", "23514"].includes(code)) {
    throw new BadRequestException("The submitted data or workflow state is not valid.");
  }
  throw error;
}

@Injectable()
export class SuppliersService {
  constructor(private readonly database: DatabaseService) {}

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
