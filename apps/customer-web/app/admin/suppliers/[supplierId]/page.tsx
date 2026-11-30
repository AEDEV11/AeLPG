import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardLayout, StatusIndicator } from "@aelpg/ui";
import { AuthenticatedApiError, fetchAuthenticatedApi } from "@/lib/api";
import { statusTone } from "../../../dashboard/status";
import { reviewComplianceDocument, reviewComplianceRecord } from "../../actions";
import { NotificationCenter } from "../../../notifications/notification-center";

export const dynamic = "force-dynamic";

type RouteProps = { params: Promise<{ supplierId: string }> };
type SupplierApplication = {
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
type ComplianceRecord = {
  id: string;
  category: string;
  displayName: string;
  referenceNumber: string | null;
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
  reviewNote: string | null;
};
type SupplierEligibility = {
  operationallyEligible: boolean;
  missingRequirements: { code: string; displayName: string }[];
};

function Navigation() {
  return (
    <ul className="dashboard-nav-list">
      <li>
        <Link href="/admin/suppliers">Supplier review</Link>
      </li>
      <li>
        <Link href="/admin/catalog">Product catalog</Link>
      </li>
      <li>
        <Link href="/admin/compliance">Compliance requirements</Link>
      </li>
    </ul>
  );
}

export default async function AdminSupplierDetailsPage({ params }: RouteProps) {
  const { supplierId } = await params;
  let data: [SupplierApplication, ComplianceRecord[], ComplianceDocument[], SupplierEligibility];
  try {
    data = (await Promise.all([
      fetchAuthenticatedApi<SupplierApplication>(
        `/admin/suppliers/${encodeURIComponent(supplierId)}/application`,
      ),
      fetchAuthenticatedApi<ComplianceRecord[]>(
        `/admin/suppliers/${encodeURIComponent(supplierId)}/compliance-records`,
      ),
      fetchAuthenticatedApi<ComplianceDocument[]>(
        `/admin/suppliers/${encodeURIComponent(supplierId)}/compliance-documents`,
      ),
      fetchAuthenticatedApi<SupplierEligibility>(
        `/admin/suppliers/${encodeURIComponent(supplierId)}/eligibility`,
      ),
    ])) as [SupplierApplication, ComplianceRecord[], ComplianceDocument[], SupplierEligibility];
  } catch (error) {
    if (error instanceof AuthenticatedApiError && error.statusCode === 404) notFound();
    if (!(error instanceof AuthenticatedApiError) || error.statusCode !== 403) throw error;
    return (
      <DashboardLayout
        title="Supplier review"
        navigation={<Navigation />}
        actions={<NotificationCenter />}
        theme="admin"
      >
        <section
          className="operations-card"
          role="alert"
          aria-labelledby="supplier-review-access-heading"
        >
          <h2 id="supplier-review-access-heading">Administrator access required</h2>
          <p>
            Sign in with an active platform account and verified MFA with supplier review
            permission.
          </p>
        </section>
      </DashboardLayout>
    );
  }

  const [application, records, documents, eligibility] = data;

  return (
    <DashboardLayout
      title={application.name}
      navigation={<Navigation />}
      actions={<NotificationCenter />}
      theme="admin"
    >
      <div className="operations-page">
        <section className="operations-card" aria-labelledby="profile-heading">
          <div className="operations-section-heading">
            <div>
              <p className="eyebrow">Supplier application</p>
              <h2 id="profile-heading">Business profile</h2>
            </div>
            <StatusIndicator tone={statusTone(application.applicationStatus)}>
              {application.applicationStatus.replaceAll("_", " ")}
            </StatusIndicator>
          </div>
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
              <dt>Contact phone</dt>
              <dd>{application.contactPhone ?? "Not provided"}</dd>
            </div>
            <div>
              <dt>Registered address</dt>
              <dd>{application.registeredAddress ?? "Not provided"}</dd>
            </div>
            <div>
              <dt>Supplier access status</dt>
              <dd>{application.status.replaceAll("_", " ")}</dd>
            </div>
          </dl>
          {application.reviewReason && (
            <p className="operations-notice">Latest review reason: {application.reviewReason}</p>
          )}
        </section>

        <section className="operations-card" aria-labelledby="records-heading">
          <p className="eyebrow">Review records</p>
          <h2 id="records-heading">Compliance metadata</h2>
          <p className="operations-notice" role="note">
            Private files are fetched through the authenticated API and are never exposed as public
            or signed storage URLs. A document review does not establish legal or regulatory
            certification.
          </p>
          {records.length ? (
            <ul className="operations-list">
              {records.map((record) => (
                <li key={record.id} className="operations-review-item">
                  <div>
                    <h3>{record.displayName}</h3>
                    <p>
                      {record.category}
                      {record.referenceNumber ? ` · ${record.referenceNumber}` : ""}
                    </p>
                    <p>
                      {record.expiresAt
                        ? `Expires ${record.expiresAt.slice(0, 10)}`
                        : "No expiry date recorded"}
                    </p>
                    <StatusIndicator tone={statusTone(record.status)}>
                      {record.status.replaceAll("_", " ")}
                    </StatusIndicator>
                    {record.reviewNote && <p>{record.reviewNote}</p>}
                    {documents
                      .filter((document) => document.complianceRecordId === record.id)
                      .map((document) => (
                        <section key={document.id} aria-label="Private compliance document">
                          <h4>Submitted document</h4>
                          <p>
                            {document.contentType} · {Math.ceil(Number(document.sizeBytes) / 1024)}{" "}
                            KB
                          </p>
                          <StatusIndicator tone={statusTone(document.status)}>
                            {document.status.replaceAll("_", " ")}
                          </StatusIndicator>
                          {document.reviewNote && <p>{document.reviewNote}</p>}
                          <Link
                            href={`/admin/suppliers/${encodeURIComponent(supplierId)}/compliance-records/${encodeURIComponent(record.id)}/documents/${encodeURIComponent(document.id)}/content`}
                          >
                            Download document
                          </Link>
                          {["PENDING", "NEEDS_CHANGES"].includes(document.status) && (
                            <form action={reviewComplianceDocument} className="operations-form">
                              <input type="hidden" name="supplierId" value={supplierId} />
                              <input type="hidden" name="recordId" value={record.id} />
                              <input type="hidden" name="documentId" value={document.id} />
                              <label>
                                Document decision
                                <select name="decision" defaultValue="NEEDS_CHANGES" required>
                                  <option value="VERIFIED">Verify document</option>
                                  <option value="NEEDS_CHANGES">Request changes</option>
                                  <option value="REJECTED">Reject document</option>
                                </select>
                              </label>
                              <label>
                                Review note
                                <textarea name="note" minLength={3} maxLength={1000} required />
                              </label>
                              <button className="button button-secondary" type="submit">
                                Save document review
                              </button>
                            </form>
                          )}
                        </section>
                      ))}
                  </div>
                  {documents.every((document) => document.complianceRecordId !== record.id) &&
                    ["PENDING", "NEEDS_CHANGES"].includes(record.status) && (
                      <form action={reviewComplianceRecord} className="operations-form">
                        <input type="hidden" name="supplierId" value={supplierId} />
                        <input type="hidden" name="recordId" value={record.id} />
                        <label>
                          Decision
                          <select name="decision" defaultValue="NEEDS_CHANGES" required>
                            <option value="VERIFIED">Mark metadata reviewed</option>
                            <option value="NEEDS_CHANGES">Request changes</option>
                            <option value="REJECTED">Reject record</option>
                          </select>
                        </label>
                        <label>
                          Review note
                          <textarea name="note" minLength={3} maxLength={1000} required />
                        </label>
                        <button className="button button-secondary" type="submit">
                          Save review note
                        </button>
                      </form>
                    )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="operations-copy">No compliance metadata records have been submitted.</p>
          )}
        </section>
        <section className="operations-card" aria-labelledby="eligibility-heading">
          <p className="eyebrow">Configured evidence status</p>
          <h2 id="eligibility-heading">Software eligibility check</h2>
          <StatusIndicator tone={eligibility.operationallyEligible ? "success" : "warning"}>
            {eligibility.operationallyEligible
              ? "Configured requirements present"
              : "Evidence missing or expired"}
          </StatusIndicator>
          <p className="operations-notice" role="note">
            This is a software check over configured evidence metadata. It is not a legal or
            regulatory determination, approval, or authorization to sell LPG.
          </p>
          {eligibility.missingRequirements.length ? (
            <ul className="operations-list">
              {eligibility.missingRequirements.map((requirement) => (
                <li className="operations-list-item" key={requirement.code}>
                  <span>{requirement.displayName}</span>
                  <span>{requirement.code}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="operations-copy">
              No active configured requirement is currently missing or expired.
            </p>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
