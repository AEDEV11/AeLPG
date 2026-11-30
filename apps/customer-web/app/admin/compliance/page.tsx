import Link from "next/link";
import { DashboardLayout, StatusIndicator } from "@aelpg/ui";
import { AuthenticatedApiError, fetchAuthenticatedApi } from "@/lib/api";
import { createComplianceRequirement, updateComplianceRequirement } from "../actions";
import { NotificationCenter } from "../../notifications/notification-center";

export const dynamic = "force-dynamic";

type Requirement = {
  id: string;
  code: string;
  displayName: string;
  description: string | null;
  isRequired: boolean;
  isActive: boolean;
};

function Navigation() {
  return (
    <ul className="dashboard-nav-list">
      <li>
        <Link href="/admin/suppliers">Supplier review</Link>
      </li>
      <li>
        <a aria-current="page" href="#requirements">
          Compliance requirements
        </a>
      </li>
      <li>
        <Link href="/admin/catalog">Product catalog</Link>
      </li>
    </ul>
  );
}

export default async function AdminComplianceRequirementsPage() {
  let requirements: Requirement[];
  try {
    requirements = await fetchAuthenticatedApi<Requirement[]>("/admin/compliance-requirements");
  } catch (error) {
    if (!(error instanceof AuthenticatedApiError) || error.statusCode !== 403) throw error;
    return (
      <DashboardLayout
        title="Compliance requirements"
        navigation={<Navigation />}
        actions={<NotificationCenter />}
        theme="admin"
      >
        <section
          className="operations-card"
          role="alert"
          aria-labelledby="compliance-access-heading"
        >
          <h2 id="compliance-access-heading">Administrator access required</h2>
          <p>
            Sign in with an active platform account, verified MFA, and supplier review permission.
          </p>
        </section>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Compliance requirements"
      navigation={<Navigation />}
      actions={<NotificationCenter />}
      theme="admin"
    >
      <div className="operations-page">
        <section
          className="operations-card"
          id="requirements"
          aria-labelledby="requirements-heading"
        >
          <p className="eyebrow">Supplier onboarding</p>
          <h2 id="requirements-heading">Configurable evidence requirements</h2>
          <p className="operations-notice" role="note">
            These settings drive a software eligibility check. They do not define legal requirements
            or establish regulatory compliance.
          </p>
          {requirements.length ? (
            <ul className="operations-list">
              {requirements.map((requirement) => (
                <li className="operations-list-item" key={requirement.id}>
                  <div>
                    <h3>{requirement.displayName}</h3>
                    <p>{requirement.code}</p>
                    {requirement.description && <p>{requirement.description}</p>}
                    <StatusIndicator tone={requirement.isActive ? "success" : "neutral"}>
                      {requirement.isActive ? "Active" : "Inactive"}
                    </StatusIndicator>
                    <StatusIndicator tone={requirement.isRequired ? "warning" : "neutral"}>
                      {requirement.isRequired ? "Required" : "Optional"}
                    </StatusIndicator>
                  </div>
                  <form
                    action={updateComplianceRequirement}
                    className="operations-form operations-form-grid"
                  >
                    <input type="hidden" name="requirementId" value={requirement.id} />
                    <label>
                      Display name
                      <input
                        name="displayName"
                        defaultValue={requirement.displayName}
                        maxLength={160}
                        required
                      />
                    </label>
                    <label>
                      Description
                      <textarea
                        name="description"
                        defaultValue={requirement.description ?? ""}
                        maxLength={1000}
                      />
                    </label>
                    <label className="operations-checkbox">
                      <input
                        type="checkbox"
                        name="isRequired"
                        defaultChecked={requirement.isRequired}
                      />{" "}
                      Required for the software eligibility check
                    </label>
                    <label className="operations-checkbox">
                      <input
                        type="checkbox"
                        name="isActive"
                        defaultChecked={requirement.isActive}
                      />{" "}
                      Active
                    </label>
                    <button className="button button-secondary" type="submit">
                      Save requirement
                    </button>
                  </form>
                  <p className="operations-copy">
                    Suppliers can add evidence using this category. Existing records are retained if
                    this requirement is deactivated.
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="operations-copy">No evidence requirements have been configured.</p>
          )}
        </section>

        <section className="operations-card" aria-labelledby="create-requirement-heading">
          <p className="eyebrow">Platform configuration</p>
          <h2 id="create-requirement-heading">Add a requirement</h2>
          <form
            action={createComplianceRequirement}
            className="operations-form operations-form-grid"
          >
            <label>
              Stable code
              <input name="code" pattern="[a-z][a-z0-9_]{1,79}" maxLength={80} required />
            </label>
            <label>
              Display name
              <input name="displayName" maxLength={160} required />
            </label>
            <label className="operations-form-wide">
              Description
              <textarea name="description" maxLength={1000} />
            </label>
            <label className="operations-checkbox">
              <input type="checkbox" name="isRequired" defaultChecked /> Required for the software
              eligibility check
            </label>
            <button className="button button-primary" type="submit">
              Create requirement
            </button>
          </form>
        </section>
      </div>
    </DashboardLayout>
  );
}
