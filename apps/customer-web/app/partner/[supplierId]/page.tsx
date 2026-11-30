import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardLayout, StatusIndicator } from "@aelpg/ui";
import { AuthenticatedApiError, fetchAuthenticatedApi } from "@/lib/api";
import { statusTone } from "../../dashboard/status";
import { StaffManagementPanel } from "./staff-management";
import { NotificationCenter } from "../../notifications/notification-center";
import {
  createBranch,
  createComplianceRecord,
  setBranchOperatingHours,
  setBranchProductListing,
  setBranchScheduleOverride,
  setBranchServiceArea,
  setSupplierProduct,
  submitSupplierApplication,
  updateBranch,
  updateComplianceRecord,
  updateSupplierApplication,
  uploadComplianceDocument,
} from "../actions";

export const dynamic = "force-dynamic";

type RouteProps = { params: Promise<{ supplierId: string }> };
type Application = {
  id: string;
  name: string;
  legalName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  registeredAddress: string | null;
  status: string;
  applicationStatus: string;
  reviewReason: string | null;
};
type Branch = {
  id: string;
  name: string;
  addressLine: string | null;
  city: string | null;
  province: string | null;
  barangay: string | null;
  postalCode: string | null;
  phoneNumber: string | null;
  status: string;
};
type ComplianceRecord = {
  id: string;
  category: string;
  displayName: string;
  referenceNumber: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  status: string;
  reviewNote: string | null;
};
type ComplianceDocument = {
  id: string;
  complianceRecordId: string;
  contentType: string;
  sizeBytes: string | number;
  status: string;
  scanStatus: string;
  scannedAt: string | null;
  reviewNote: string | null;
};
type CatalogProduct = {
  id: string;
  sku: string;
  brand: string;
  displayName: string;
  capacityKg: string | number;
  isActive?: boolean;
};
type BranchOperation = {
  branchId: string;
  hours: {
    dayOfWeek: number;
    opensAt: string | null;
    closesAt: string | null;
    isClosed: boolean;
  }[];
  scheduleOverrides: {
    id: string;
    date: string;
    opensAt: string | null;
    closesAt: string | null;
    isClosed: boolean;
    reason: string;
  }[];
  serviceAreas: { id: string; name: string; geojson: Record<string, unknown>; isActive: boolean }[];
  products: {
    productId: string;
    sku: string;
    brand: string;
    displayName: string;
    capacityKg: string | number;
    isActive: boolean;
    unitPrice: string;
    exchangeRequired: boolean;
    emptyCylinderDiscount: string;
    exchangeNotes: string | null;
    priceHistory: {
      previousPrice: string | null;
      newPrice: string;
      currency: string;
      createdAt: string;
    }[];
  }[];
};
type ComplianceRequirement = { id: string; code: string; displayName: string; isRequired: boolean };
type OperationalEligibility = {
  operationallyEligible: boolean;
  missingRequirements: { code: string; displayName: string }[];
};

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Navigation({ supplierId }: { supplierId: string }) {
  return (
    <ul className="dashboard-nav-list">
      <li>
        <Link href="/partner">Supplier applications</Link>
      </li>
      <li>
        <a aria-current="page" href={`#application`}>
          Business profile
        </a>
      </li>
      <li>
        <a href="#branches">Branches</a>
      </li>
      <li>
        <a href="#compliance">Compliance records</a>
      </li>
      <li>
        <a href="#catalog">Product catalog</a>
      </li>
      <li className="dashboard-nav-context">Supplier {supplierId.slice(0, 8)}</li>
    </ul>
  );
}

function BranchOperationsPanel({
  supplierId,
  branchId,
  operation,
  products,
}: {
  supplierId: string;
  branchId: string;
  operation: BranchOperation | undefined;
  products: CatalogProduct[];
}) {
  const hoursByDay = new Map((operation?.hours ?? []).map((hours) => [hours.dayOfWeek, hours]));
  const listedProductIds = new Set((operation?.products ?? []).map((listing) => listing.productId));
  const eligibleProducts = products.filter(
    (product) => product.isActive && !listedProductIds.has(product.id),
  );

  return (
    <div className="operations-branch-settings">
      <form action={setBranchOperatingHours} className="operations-form operations-form-grid">
        <input type="hidden" name="supplierId" value={supplierId} />
        <input type="hidden" name="branchId" value={branchId} />
        <fieldset className="operations-form-grid operations-form-wide">
          <legend>Weekly operating hours</legend>
          <p className="operations-copy">
            Use the branch’s local time. Closed days do not need opening or closing times.
          </p>
          {weekdays.map((weekday, dayOfWeek) => {
            const saved = hoursByDay.get(dayOfWeek);
            return (
              <div className="operations-hours-row" key={weekday}>
                <strong>{weekday}</strong>
                <label className="operations-checkbox">
                  <input
                    type="checkbox"
                    name={`closed_${dayOfWeek}`}
                    defaultChecked={saved?.isClosed ?? false}
                  />
                  Closed
                </label>
                <label>
                  Opens
                  <input
                    type="time"
                    name={`opensAt_${dayOfWeek}`}
                    defaultValue={saved?.opensAt ?? ""}
                    required={!saved?.isClosed}
                  />
                </label>
                <label>
                  Closes
                  <input
                    type="time"
                    name={`closesAt_${dayOfWeek}`}
                    defaultValue={saved?.closesAt ?? ""}
                    required={!saved?.isClosed}
                  />
                </label>
              </div>
            );
          })}
          <button className="button button-secondary" type="submit">
            Save weekly hours
          </button>
        </fieldset>
      </form>

      <section aria-labelledby={`overrides-${branchId}`}>
        <h4 id={`overrides-${branchId}`}>Date-specific schedule changes</h4>
        {operation?.scheduleOverrides.length ? (
          <ul className="operations-document-list">
            {operation.scheduleOverrides.map((override) => (
              <li key={override.id}>
                <strong>{override.date}</strong>
                <span>
                  {override.isClosed ? "Closed" : `${override.opensAt}–${override.closesAt}`}
                </span>
                <span>{override.reason}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="operations-copy">No upcoming schedule overrides.</p>
        )}
        <form action={setBranchScheduleOverride} className="operations-form operations-form-grid">
          <input type="hidden" name="supplierId" value={supplierId} />
          <input type="hidden" name="branchId" value={branchId} />
          <label>
            Date
            <input type="date" name="date" required />
          </label>
          <label className="operations-checkbox">
            <input type="checkbox" name="isClosed" /> Closed all day
          </label>
          <label>
            Opens
            <input type="time" name="opensAt" defaultValue="09:00" />
          </label>
          <label>
            Closes
            <input type="time" name="closesAt" defaultValue="17:00" />
          </label>
          <label className="operations-form-wide">
            Reason
            <input name="reason" maxLength={500} minLength={3} required />
          </label>
          <button className="button button-secondary" type="submit">
            Save schedule override
          </button>
        </form>
      </section>

      <section aria-labelledby={`areas-${branchId}`}>
        <h4 id={`areas-${branchId}`}>PostGIS delivery service areas</h4>
        {operation?.serviceAreas.length ? (
          <ul className="operations-document-list">
            {operation.serviceAreas.map((area) => (
              <li key={area.id} className="operations-review-item">
                <div>
                  <strong>{area.name}</strong>
                  <StatusIndicator tone={area.isActive ? "success" : "neutral"}>
                    {area.isActive ? "Active" : "Inactive"}
                  </StatusIndicator>
                </div>
                <form action={setBranchServiceArea} className="operations-form">
                  <input type="hidden" name="supplierId" value={supplierId} />
                  <input type="hidden" name="branchId" value={branchId} />
                  <label>
                    Area name
                    <input name="name" maxLength={120} defaultValue={area.name} required />
                  </label>
                  <label className="operations-checkbox">
                    <input type="checkbox" name="isActive" defaultChecked={area.isActive} /> Active
                  </label>
                  <label>
                    GeoJSON Polygon or MultiPolygon
                    <textarea
                      name="geojson"
                      rows={4}
                      maxLength={30000}
                      defaultValue={JSON.stringify(area.geojson)}
                      required
                    />
                  </label>
                  <button className="button button-secondary" type="submit">
                    Save area
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="operations-copy">No service areas recorded.</p>
        )}
        <p className="operations-copy">
          Use GeoJSON coordinates in longitude, latitude order. The API validates geometry and the
          supported Philippines bounds.
        </p>
        <form action={setBranchServiceArea} className="operations-form operations-form-grid">
          <input type="hidden" name="supplierId" value={supplierId} />
          <input type="hidden" name="branchId" value={branchId} />
          <label>
            Area name
            <input name="name" maxLength={120} required />
          </label>
          <label className="operations-checkbox">
            <input type="checkbox" name="isActive" defaultChecked /> Active
          </label>
          <label className="operations-form-wide">
            GeoJSON Polygon or MultiPolygon
            <textarea name="geojson" rows={5} maxLength={30000} required />
          </label>
          <button className="button button-secondary" type="submit">
            Save service area
          </button>
        </form>
      </section>

      <section aria-labelledby={`branch-catalog-${branchId}`}>
        <h4 id={`branch-catalog-${branchId}`}>Branch listings and pricing</h4>
        {operation?.products.length ? (
          <ul className="operations-list">
            {operation.products.map((listing) => (
              <li className="operations-list-item" key={listing.productId}>
                <div>
                  <h5>
                    {listing.brand} {listing.displayName}
                  </h5>
                  <p>
                    {listing.sku} · {listing.capacityKg} kg · PHP {listing.unitPrice}
                  </p>
                </div>
                <form
                  action={setBranchProductListing}
                  className="operations-form operations-form-grid"
                >
                  <input type="hidden" name="supplierId" value={supplierId} />
                  <input type="hidden" name="branchId" value={branchId} />
                  <input type="hidden" name="productId" value={listing.productId} />
                  <label className="operations-checkbox">
                    <input type="checkbox" name="isActive" defaultChecked={listing.isActive} />{" "}
                    Listed at this branch
                  </label>
                  <label>
                    Unit price (PHP)
                    <input
                      type="number"
                      name="unitPrice"
                      min="0.01"
                      max="999999.99"
                      step="0.01"
                      defaultValue={listing.unitPrice}
                      required
                    />
                  </label>
                  <label className="operations-checkbox">
                    <input
                      type="checkbox"
                      name="exchangeRequired"
                      defaultChecked={listing.exchangeRequired}
                    />{" "}
                    Empty-cylinder exchange required
                  </label>
                  <label>
                    Empty-cylinder exchange discount (PHP)
                    <input
                      type="number"
                      name="emptyCylinderDiscount"
                      min="0"
                      max="999999.99"
                      step="0.01"
                      defaultValue={listing.emptyCylinderDiscount}
                      required
                    />
                  </label>
                  <label className="operations-form-wide">
                    Exchange policy notes
                    <input
                      name="exchangeNotes"
                      maxLength={500}
                      defaultValue={listing.exchangeNotes ?? ""}
                    />
                  </label>
                  <button className="button button-secondary" type="submit">
                    Save branch listing
                  </button>
                </form>
                {listing.priceHistory.length > 0 && (
                  <details>
                    <summary>Immutable price history</summary>
                    <ul className="operations-document-list">
                      {listing.priceHistory.map((entry, index) => (
                        <li key={`${entry.createdAt}-${index}`}>
                          <span>{entry.createdAt.slice(0, 10)}</span>
                          <span>
                            {entry.previousPrice
                              ? `PHP ${entry.previousPrice} → `
                              : "Initial price · "}
                            PHP {entry.newPrice}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="operations-copy">No products are listed at this branch.</p>
        )}
        {eligibleProducts.length ? (
          <form action={setBranchProductListing} className="operations-form operations-form-grid">
            <input type="hidden" name="supplierId" value={supplierId} />
            <input type="hidden" name="branchId" value={branchId} />
            <label>
              Supplier product
              <select name="productId" required defaultValue="">
                <option value="" disabled>
                  Select a product
                </option>
                {eligibleProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.brand} {product.displayName} · {product.capacityKg} kg
                  </option>
                ))}
              </select>
            </label>
            <input type="hidden" name="isActive" value="on" />
            <label>
              Unit price (PHP)
              <input
                type="number"
                name="unitPrice"
                min="0.01"
                max="999999.99"
                step="0.01"
                required
              />
            </label>
            <label className="operations-checkbox">
              <input type="checkbox" name="exchangeRequired" /> Empty-cylinder exchange required
            </label>
            <label>
              Empty-cylinder exchange discount (PHP)
              <input
                type="number"
                name="emptyCylinderDiscount"
                min="0"
                max="999999.99"
                step="0.01"
                defaultValue="0"
                required
              />
            </label>
            <label className="operations-form-wide">
              Exchange policy notes
              <input name="exchangeNotes" maxLength={500} />
            </label>
            <button className="button button-secondary" type="submit">
              Add branch listing
            </button>
          </form>
        ) : (
          <p className="operations-copy">
            Add a product to the supplier catalog before listing it at a branch.
          </p>
        )}
        <p className="operations-notice" role="note">
          Branch prices and exchange rules are administrative catalog data. Checkout, inventory
          reservation, and LPG sales are not active.
        </p>
      </section>
    </div>
  );
}

export default async function PartnerSupplierPage({ params }: RouteProps) {
  const { supplierId } = await params;
  let data: [
    Application,
    Branch[],
    BranchOperation[],
    ComplianceRecord[],
    CatalogProduct[],
    CatalogProduct[],
    ComplianceDocument[],
    ComplianceRequirement[],
    OperationalEligibility,
  ];
  try {
    data = (await Promise.all([
      fetchAuthenticatedApi<Application>(
        `/suppliers/${encodeURIComponent(supplierId)}/application`,
      ),
      fetchAuthenticatedApi<Branch[]>(`/suppliers/${encodeURIComponent(supplierId)}/branches`),
      fetchAuthenticatedApi<BranchOperation[]>(
        `/suppliers/${encodeURIComponent(supplierId)}/branch-operations`,
      ),
      fetchAuthenticatedApi<ComplianceRecord[]>(
        `/suppliers/${encodeURIComponent(supplierId)}/compliance-records`,
      ),
      fetchAuthenticatedApi<CatalogProduct[]>(
        `/suppliers/${encodeURIComponent(supplierId)}/catalog`,
      ),
      fetchAuthenticatedApi<CatalogProduct[]>("/catalog/products"),
      fetchAuthenticatedApi<ComplianceDocument[]>(
        `/suppliers/${encodeURIComponent(supplierId)}/compliance-documents`,
      ),
      fetchAuthenticatedApi<ComplianceRequirement[]>(
        `/suppliers/${encodeURIComponent(supplierId)}/compliance-requirements`,
      ),
      fetchAuthenticatedApi<OperationalEligibility>(
        `/suppliers/${encodeURIComponent(supplierId)}/eligibility`,
      ),
    ])) as [
      Application,
      Branch[],
      BranchOperation[],
      ComplianceRecord[],
      CatalogProduct[],
      CatalogProduct[],
      ComplianceDocument[],
      ComplianceRequirement[],
      OperationalEligibility,
    ];
  } catch (error) {
    if (error instanceof AuthenticatedApiError && error.statusCode === 404) notFound();
    if (!(error instanceof AuthenticatedApiError) || error.statusCode !== 403) throw error;
    return (
      <DashboardLayout
        title="Supplier workspace"
        navigation={<Navigation supplierId={supplierId} />}
        theme="partner"
      >
        <section className="operations-card" role="alert" aria-labelledby="supplier-access-heading">
          <h2 id="supplier-access-heading">Supplier access unavailable</h2>
          <p>Your account does not have permission to manage this supplier.</p>
        </section>
      </DashboardLayout>
    );
  }

  const [
    application,
    branches,
    branchOperations,
    complianceRecords,
    supplierCatalog,
    products,
    complianceDocuments,
    complianceRequirements,
    operationalEligibility,
  ] = data;
  if (!application) {
    notFound();
  }
  const editable = ["DRAFT", "NEEDS_CHANGES"].includes(application.applicationStatus);
  const selected = new Map(
    supplierCatalog.map((product) => [product.id, product.isActive === true]),
  );
  const branchOperationById = new Map(
    branchOperations.map((operation) => [operation.branchId, operation]),
  );

  return (
    <DashboardLayout
      title={application.name}
      navigation={<Navigation supplierId={supplierId} />}
      actions={<NotificationCenter />}
      theme="partner"
    >
      <div className="operations-page">
        <section className="operations-card" id="application" aria-labelledby="application-heading">
          <div className="operations-section-heading">
            <div>
              <p className="eyebrow">Supplier application</p>
              <h2 id="application-heading">Business profile</h2>
            </div>
            <StatusIndicator tone={statusTone(application.applicationStatus)}>
              {application.applicationStatus.replaceAll("_", " ")}
            </StatusIndicator>
          </div>
          {application.reviewReason && (
            <p className="operations-notice" role="status">
              Review note: {application.reviewReason}
            </p>
          )}
          {editable ? (
            <form
              action={updateSupplierApplication}
              className="operations-form operations-form-grid"
            >
              <input type="hidden" name="supplierId" value={supplierId} />
              <label>
                Business name
                <input name="name" defaultValue={application.name} maxLength={160} required />
              </label>
              <label>
                Registered legal name
                <input
                  name="legalName"
                  defaultValue={application.legalName ?? ""}
                  maxLength={200}
                  required
                />
              </label>
              <label>
                Business contact email
                <input
                  name="contactEmail"
                  type="email"
                  defaultValue={application.contactEmail ?? ""}
                  maxLength={320}
                  required
                />
              </label>
              <label>
                Business contact phone
                <input
                  name="contactPhone"
                  type="tel"
                  defaultValue={application.contactPhone ?? ""}
                  maxLength={32}
                />
              </label>
              <label className="operations-form-wide">
                Registered business address
                <textarea
                  name="registeredAddress"
                  defaultValue={application.registeredAddress ?? ""}
                  maxLength={500}
                  required
                />
              </label>
              <button className="button button-secondary" type="submit">
                Save business profile
              </button>
            </form>
          ) : (
            <dl className="operations-details">
              <div>
                <dt>Legal name</dt>
                <dd>{application.legalName ?? "Not provided"}</dd>
              </div>
              <div>
                <dt>Contact email</dt>
                <dd>{application.contactEmail ?? "Not provided"}</dd>
              </div>
              <div>
                <dt>Registered address</dt>
                <dd>{application.registeredAddress ?? "Not provided"}</dd>
              </div>
            </dl>
          )}
          {editable && (
            <form action={submitSupplierApplication} className="operations-inline-form">
              <input type="hidden" name="supplierId" value={supplierId} />
              <button className="button button-primary" type="submit">
                Submit for platform review
              </button>
              <p>
                Submission records an application review state; it does not establish legal
                compliance or enable sales.
              </p>
            </form>
          )}
        </section>

        <section className="operations-card" id="branches" aria-labelledby="branches-heading">
          <p className="eyebrow">Locations</p>
          <h2 id="branches-heading">Branches</h2>
          {branches.length ? (
            <ul className="operations-list">
              {branches.map((branch) => (
                <li key={branch.id} className="operations-list-item">
                  <div>
                    <h3>{branch.name}</h3>
                    <p>
                      {[branch.addressLine, branch.city, branch.province]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                  <StatusIndicator tone={statusTone(branch.status)}>
                    {branch.status}
                  </StatusIndicator>
                  <Link
                    className="button button-secondary"
                    href={`/partner/${encodeURIComponent(supplierId)}/branches/${encodeURIComponent(branch.id)}/staff`}
                  >
                    Branch personnel
                  </Link>
                  <form action={updateBranch} className="operations-form operations-form-grid">
                    <input type="hidden" name="supplierId" value={supplierId} />
                    <input type="hidden" name="branchId" value={branch.id} />
                    <fieldset className="operations-form-grid operations-form-wide">
                      <legend>Update {branch.name}</legend>
                      <label>
                        Branch name
                        <input name="name" defaultValue={branch.name} maxLength={160} required />
                      </label>
                      <label>
                        Street address
                        <input
                          name="addressLine"
                          defaultValue={branch.addressLine ?? ""}
                          maxLength={240}
                          required
                        />
                      </label>
                      <label>
                        Barangay
                        <input
                          name="barangay"
                          defaultValue={branch.barangay ?? ""}
                          maxLength={120}
                        />
                      </label>
                      <label>
                        City or municipality
                        <input
                          name="city"
                          defaultValue={branch.city ?? ""}
                          maxLength={120}
                          required
                        />
                      </label>
                      <label>
                        Province
                        <input
                          name="province"
                          defaultValue={branch.province ?? ""}
                          maxLength={120}
                          required
                        />
                      </label>
                      <label>
                        Postal code
                        <input
                          name="postalCode"
                          defaultValue={branch.postalCode ?? ""}
                          maxLength={16}
                        />
                      </label>
                      <label>
                        Branch phone
                        <input
                          name="phoneNumber"
                          type="tel"
                          defaultValue={branch.phoneNumber ?? ""}
                          maxLength={32}
                        />
                      </label>
                      <label>
                        Branch status
                        <select name="status" defaultValue={branch.status} required>
                          <option value="ACTIVE">Active</option>
                          <option value="SUSPENDED">Suspended</option>
                        </select>
                      </label>
                      <button className="button button-secondary" type="submit">
                        Save branch
                      </button>
                    </fieldset>
                  </form>
                  <BranchOperationsPanel
                    supplierId={supplierId}
                    branchId={branch.id}
                    operation={branchOperationById.get(branch.id)}
                    products={supplierCatalog}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="operations-copy">No branches have been added.</p>
          )}
          <form action={createBranch} className="operations-form operations-form-grid">
            <input type="hidden" name="supplierId" value={supplierId} />
            <h3 className="operations-form-wide">Add a branch</h3>
            <label>
              Branch name
              <input name="name" maxLength={160} required />
            </label>
            <label>
              Street address
              <input name="addressLine" maxLength={240} required />
            </label>
            <label>
              Barangay
              <input name="barangay" maxLength={120} />
            </label>
            <label>
              City or municipality
              <input name="city" maxLength={120} required />
            </label>
            <label>
              Province
              <input name="province" maxLength={120} required />
            </label>
            <label>
              Postal code
              <input name="postalCode" maxLength={16} />
            </label>
            <label>
              Branch phone
              <input name="phoneNumber" type="tel" maxLength={32} />
            </label>
            <button className="button button-secondary" type="submit">
              Add branch
            </button>
          </form>
        </section>

        <StaffManagementPanel supplierId={supplierId} />

        <section className="operations-card" aria-labelledby="eligibility-heading">
          <p className="eyebrow">Required evidence</p>
          <h2 id="eligibility-heading">Operational eligibility check</h2>
          <StatusIndicator
            tone={operationalEligibility.operationallyEligible ? "success" : "warning"}
          >
            {operationalEligibility.operationallyEligible
              ? "Configured requirements present"
              : "Evidence still required"}
          </StatusIndicator>
          <p className="operations-copy">
            This software check reports configured evidence and expiry metadata. It is not a legal
            or regulatory determination and does not enable sales.
          </p>
          {operationalEligibility.missingRequirements.length ? (
            <ul className="operations-list">
              {operationalEligibility.missingRequirements.map((requirement) => (
                <li className="operations-list-item" key={requirement.code}>
                  <span>{requirement.displayName}</span>
                  <span>{requirement.code}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="operations-copy">
              No active required evidence is currently missing or expired.
            </p>
          )}
          {complianceRequirements.length > 0 && (
            <p className="operations-copy">
              Active platform requirements:{" "}
              {complianceRequirements.map((requirement) => requirement.displayName).join(", ")}
            </p>
          )}
        </section>

        <section className="operations-card" id="compliance" aria-labelledby="compliance-heading">
          <p className="eyebrow">Review records</p>
          <h2 id="compliance-heading">Compliance metadata</h2>
          <p className="operations-notice" role="note">
            Upload a PDF, JPEG, or PNG up to 4 MiB for each record. Files are private and available
            only through authorized AeLPG accounts. A document review does not establish legal or
            regulatory compliance.
          </p>
          <datalist id="compliance-requirement-codes">
            {complianceRequirements.map((requirement) => (
              <option key={requirement.id} value={requirement.code}>
                {requirement.displayName}
              </option>
            ))}
          </datalist>
          {complianceRecords.length ? (
            <ul className="operations-list">
              {complianceRecords.map((record) => (
                <li key={record.id} className="operations-list-item operations-compliance-item">
                  <div>
                    <h3>{record.displayName}</h3>
                    <p>
                      {record.category}
                      {record.referenceNumber ? ` · ${record.referenceNumber}` : ""}
                      {record.expiresAt ? ` · Expires ${record.expiresAt.slice(0, 10)}` : ""}
                    </p>
                    {record.reviewNote && <p>{record.reviewNote}</p>}
                  </div>
                  <StatusIndicator tone={statusTone(record.status)}>
                    {record.status.replaceAll("_", " ")}
                  </StatusIndicator>
                  {complianceDocuments.some(
                    (document) => document.complianceRecordId === record.id,
                  ) && (
                    <div>
                      <h4>Private documents</h4>
                      <ul className="operations-document-list">
                        {complianceDocuments
                          .filter((document) => document.complianceRecordId === record.id)
                          .map((document) => (
                            <li key={document.id}>
                              <StatusIndicator tone={statusTone(document.status)}>
                                {document.status.replaceAll("_", " ")}
                              </StatusIndicator>
                              <span>
                                {document.contentType} ·{" "}
                                {Math.ceil(Number(document.sizeBytes) / 1024)} KB
                              </span>
                              {document.reviewNote && <span>{document.reviewNote}</span>}
                              <Link
                                href={`/partner/${encodeURIComponent(supplierId)}/compliance-records/${encodeURIComponent(record.id)}/documents/${encodeURIComponent(document.id)}/content`}
                              >
                                Download document
                              </Link>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                  {["PENDING", "NEEDS_CHANGES"].includes(record.status) && (
                    <form
                      action={uploadComplianceDocument}
                      className="operations-form operations-form-grid"
                      encType="multipart/form-data"
                    >
                      <input type="hidden" name="supplierId" value={supplierId} />
                      <input type="hidden" name="recordId" value={record.id} />
                      <label>
                        Compliance document (PDF, JPEG, or PNG, up to 4 MiB)
                        <input
                          name="file"
                          type="file"
                          accept="application/pdf,image/jpeg,image/png"
                          required
                        />
                      </label>
                      <button className="button button-secondary" type="submit">
                        Upload private document
                      </button>
                    </form>
                  )}
                  {["PENDING", "NEEDS_CHANGES"].includes(record.status) && (
                    <form
                      action={updateComplianceRecord}
                      className="operations-form operations-form-grid"
                    >
                      <input type="hidden" name="supplierId" value={supplierId} />
                      <input type="hidden" name="recordId" value={record.id} />
                      <label>
                        Category
                        <input
                          name="category"
                          list="compliance-requirement-codes"
                          defaultValue={record.category}
                          maxLength={80}
                          required
                        />
                      </label>
                      <label>
                        Record name
                        <input
                          name="displayName"
                          defaultValue={record.displayName}
                          maxLength={160}
                          required
                        />
                      </label>
                      <label>
                        Reference number
                        <input
                          name="referenceNumber"
                          defaultValue={record.referenceNumber ?? ""}
                          maxLength={120}
                        />
                      </label>
                      <label>
                        Issue date
                        <input
                          name="issuedAt"
                          type="date"
                          defaultValue={record.issuedAt?.slice(0, 10) ?? ""}
                        />
                      </label>
                      <label>
                        Expiry date
                        <input
                          name="expiresAt"
                          type="date"
                          defaultValue={record.expiresAt?.slice(0, 10) ?? ""}
                        />
                      </label>
                      <button className="button button-secondary" type="submit">
                        Update record details
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="operations-copy">No compliance metadata records have been submitted.</p>
          )}
          <form action={createComplianceRecord} className="operations-form operations-form-grid">
            <input type="hidden" name="supplierId" value={supplierId} />
            <h3 className="operations-form-wide">Add record details</h3>
            <label>
              Category
              <input name="category" list="compliance-requirement-codes" maxLength={80} required />
            </label>
            <label>
              Record name
              <input name="displayName" maxLength={160} required />
            </label>
            <label>
              Reference number
              <input name="referenceNumber" maxLength={120} />
            </label>
            <label>
              Issue date
              <input name="issuedAt" type="date" />
            </label>
            <label>
              Expiry date
              <input name="expiresAt" type="date" />
            </label>
            <button className="button button-secondary" type="submit">
              Submit record details
            </button>
          </form>
        </section>

        <section className="operations-card" id="catalog" aria-labelledby="catalog-heading">
          <p className="eyebrow">Shared products</p>
          <h2 id="catalog-heading">Product catalog</h2>
          <p className="operations-copy">
            Select products your business carries. This does not set branch pricing, inventory, or
            customer availability.
          </p>
          {products.length ? (
            <ul className="operations-list">
              {products.map((product) => {
                const isActive = selected.get(product.id) ?? false;
                return (
                  <li key={product.id} className="operations-list-item">
                    <div>
                      <h3>
                        {product.brand} {product.displayName}
                      </h3>
                      <p>
                        {product.sku} · {product.capacityKg} kg
                      </p>
                    </div>
                    <form action={setSupplierProduct}>
                      <input type="hidden" name="supplierId" value={supplierId} />
                      <input type="hidden" name="productId" value={product.id} />
                      <input type="hidden" name="isActive" value={String(!isActive)} />
                      <button className="button button-secondary" type="submit">
                        {isActive ? "Remove from catalog" : "Add to catalog"}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="operations-copy">No active shared products are available yet.</p>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
