import Link from "next/link";
import { DashboardLayout, EmptyState } from "@aelpg/ui";
import { AuthenticatedApiError, fetchAuthenticatedApi } from "@/lib/api";
import { reviewSupplierApplication } from "../actions";
import { NotificationCenter } from "../../notifications/notification-center";

export const dynamic = "force-dynamic";

type ReviewItem = {
  id: string;
  name: string;
  legalName: string | null;
  contactEmail: string | null;
  applicationStatus: string;
  submittedAt: string | null;
};

function Navigation() {
  return (
    <ul className="dashboard-nav-list">
      <li>
        <Link aria-current="page" href="/admin/suppliers">
          Supplier review
        </Link>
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

export default async function AdminSupplierQueuePage() {
  let applications: ReviewItem[];
  try {
    applications = await fetchAuthenticatedApi<ReviewItem[]>(
      "/admin/suppliers/applications?status=SUBMITTED",
    );
  } catch (error) {
    if (!(error instanceof AuthenticatedApiError) || error.statusCode !== 403) throw error;
    return (
      <DashboardLayout
        title="Supplier review"
        navigation={<Navigation />}
        actions={<NotificationCenter />}
        theme="admin"
      >
        <section className="operations-card" role="alert" aria-labelledby="admin-access-heading">
          <h2 id="admin-access-heading">Administrator access required</h2>
          <p>
            Sign in with an active platform account and a verified MFA session with supplier review
            permission.
          </p>
        </section>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Supplier review"
      navigation={<Navigation />}
      actions={<NotificationCenter />}
      theme="admin"
    >
      <div className="operations-page">
        <section className="operations-card" aria-labelledby="queue-heading">
          <p className="eyebrow">AELPG-004</p>
          <h2 id="queue-heading">Submitted applications</h2>
          <p className="operations-notice" role="note">
            Platform decisions record an internal workflow status. They do not certify legal or
            regulatory compliance and do not enable live sales.
          </p>
          {applications.length ? (
            <ul className="operations-list">
              {applications.map((application) => (
                <li key={application.id} className="operations-review-item">
                  <div>
                    <h3>
                      <Link href={`/admin/suppliers/${application.id}`}>{application.name}</Link>
                    </h3>
                    <p>{application.legalName ?? "Legal name not provided"}</p>
                    <p>{application.contactEmail ?? "Contact email not provided"}</p>
                    <p>
                      Submitted{" "}
                      {application.submittedAt
                        ? new Date(application.submittedAt).toLocaleDateString("en-PH")
                        : "date unavailable"}
                    </p>
                  </div>
                  <form action={reviewSupplierApplication} className="operations-form">
                    <input type="hidden" name="supplierId" value={application.id} />
                    <label>
                      Decision
                      <select name="decision" defaultValue="NEEDS_CHANGES" required>
                        <option value="APPROVED">Approve application</option>
                        <option value="NEEDS_CHANGES">Request changes</option>
                        <option value="REJECTED">Reject application</option>
                      </select>
                    </label>
                    <label>
                      Review reason
                      <textarea name="reason" minLength={3} maxLength={1000} required />
                    </label>
                    <button className="button button-primary" type="submit">
                      Record decision
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              illustration="suppliers"
              title="No submitted applications"
              description="New applications appear here after a supplier submits its business profile."
            />
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
