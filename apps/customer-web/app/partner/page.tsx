import Link from "next/link";
import { DashboardLayout, EmptyState, StatusIndicator } from "@aelpg/ui";
import { fetchAuthenticatedApi } from "@/lib/api";
import { statusTone } from "../dashboard/status";
import { createSupplierApplication } from "./actions";
import { NotificationCenter } from "../notifications/notification-center";

export const dynamic = "force-dynamic";

type SupplierApplication = {
  id: string;
  name: string;
  legalName: string | null;
  status: string;
  applicationStatus: string;
  submittedAt: string | null;
  reviewReason: string | null;
};

function Navigation() {
  return (
    <ul className="dashboard-nav-list">
      <li>
        <Link aria-current="page" href="/partner">
          Supplier workspace
        </Link>
      </li>
    </ul>
  );
}

export default async function PartnerHomePage() {
  const applications =
    await fetchAuthenticatedApi<SupplierApplication[]>("/suppliers/applications");

  return (
    <DashboardLayout
      title="Partner workspace"
      navigation={<Navigation />}
      actions={<NotificationCenter />}
      theme="partner"
    >
      <div className="operations-page">
        <section className="operations-card" aria-labelledby="applications-heading">
          <div className="operations-section-heading">
            <div>
              <p className="eyebrow">Supplier onboarding</p>
              <h2 id="applications-heading">Your supplier applications</h2>
            </div>
          </div>
          {applications.length ? (
            <ul className="operations-list">
              {applications.map((application) => (
                <li key={application.id} className="operations-list-item">
                  <div>
                    <h3>{application.name}</h3>
                    {application.legalName && <p>{application.legalName}</p>}
                  </div>
                  <StatusIndicator tone={statusTone(application.applicationStatus)}>
                    {application.applicationStatus.replaceAll("_", " ")}
                  </StatusIndicator>
                  <Link className="button button-secondary" href={`/partner/${application.id}`}>
                    Open application
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              illustration="suppliers"
              title="No supplier applications yet"
              description="Start a draft to add your business details and branches for review."
            />
          )}
        </section>

        <section className="operations-card" aria-labelledby="new-application-heading">
          <p className="eyebrow">Get started</p>
          <h2 id="new-application-heading">Create a supplier application</h2>
          <p className="operations-copy">
            Creating an application does not approve a supplier or enable LPG sales. Platform review
            and separate release checks are required.
          </p>
          <form action={createSupplierApplication} className="operations-form">
            <label htmlFor="supplier-name">Business name</label>
            <input id="supplier-name" name="name" maxLength={160} minLength={2} required />
            <button className="button button-primary" type="submit">
              Create draft
            </button>
          </form>
        </section>
      </div>
    </DashboardLayout>
  );
}
