import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardLayout, StatusIndicator } from "@aelpg/ui";
import { AuthenticatedApiError, fetchAuthenticatedApi } from "@/lib/api";
import { statusTone } from "../../dashboard/status";
import {
  createBranch,
  createComplianceRecord,
  setSupplierProduct,
  submitSupplierApplication,
  updateBranch,
  updateComplianceRecord,
  updateSupplierApplication,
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
type CatalogProduct = {
  id: string;
  sku: string;
  brand: string;
  displayName: string;
  capacityKg: string | number;
  isActive?: boolean;
};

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

export default async function PartnerSupplierPage({ params }: RouteProps) {
  const { supplierId } = await params;
  let data: [Application, Branch[], ComplianceRecord[], CatalogProduct[], CatalogProduct[]];
  try {
    data = (await Promise.all([
      fetchAuthenticatedApi<Application>(
        `/suppliers/${encodeURIComponent(supplierId)}/application`,
      ),
      fetchAuthenticatedApi<Branch[]>(`/suppliers/${encodeURIComponent(supplierId)}/branches`),
      fetchAuthenticatedApi<ComplianceRecord[]>(
        `/suppliers/${encodeURIComponent(supplierId)}/compliance-records`,
      ),
      fetchAuthenticatedApi<CatalogProduct[]>(
        `/suppliers/${encodeURIComponent(supplierId)}/catalog`,
      ),
      fetchAuthenticatedApi<CatalogProduct[]>("/catalog/products"),
    ])) as [Application, Branch[], ComplianceRecord[], CatalogProduct[], CatalogProduct[]];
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

  const [application, branches, complianceRecords, supplierCatalog, products] = data;
  if (!application) {
    notFound();
  }
  const editable = ["DRAFT", "NEEDS_CHANGES"].includes(application.applicationStatus);
  const selected = new Map(
    supplierCatalog.map((product) => [product.id, product.isActive === true]),
  );

  return (
    <DashboardLayout
      title={application.name}
      navigation={<Navigation supplierId={supplierId} />}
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

        <section className="operations-card" id="compliance" aria-labelledby="compliance-heading">
          <p className="eyebrow">Review records</p>
          <h2 id="compliance-heading">Compliance metadata</h2>
          <p className="operations-notice" role="note">
            This form stores record details only. Private document upload and storage are not
            enabled; do not enter file URLs or place supplier documents in this repository.
          </p>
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
              <input name="category" maxLength={80} required />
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
