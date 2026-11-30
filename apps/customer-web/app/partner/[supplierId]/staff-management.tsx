"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type StaffMember = {
  userId: string;
  firstName?: string | null;
  lastName?: string | null;
  email: string;
  status: string;
  roleKey?: string;
  roleName?: string;
  roles?: { key: string; name: string }[];
  branchName?: string | null;
  branchAssignments?: { branchId: string; branchName: string; status: string; roleKey: string }[];
  joinedAt: string;
  revokedAt?: string | null;
};

type Invitation = {
  id: string;
  branchId: string | null;
  branchName: string | null;
  invitedEmail: string;
  roleKey: string;
  roleName: string;
  status: string;
  expiresAt: string;
  createdAt: string;
};

const supplierRoles = [
  ["SUPPLIER_ADMIN", "Supplier administrator"],
  ["INVENTORY_MANAGER", "Inventory manager"],
  ["SALES_PERSONNEL", "Sales personnel"],
  ["DISPATCHER", "Dispatcher"],
  ["DELIVERY_PERSONNEL", "Delivery personnel"],
  ["ACCOUNTANT", "Accountant"],
];

export function StaffManagementPanel({
  supplierId,
  branchId,
  branchName,
}: {
  supplierId: string;
  branchId?: string;
  branchName?: string;
}) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState(branchId ? "BRANCH_MANAGER" : "INVENTORY_MANAGER");
  const [expiresInDays, setExpiresInDays] = useState("7");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const root = `/suppliers/${encodeURIComponent(supplierId)}${branchId ? `/branches/${encodeURIComponent(branchId)}` : ""}`;
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

  const request = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const supabase = getSupabaseBrowserClient();
      const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
      if (!data.session) throw new Error("Sign in to view or manage supplier staff.");
      const response = await fetch(`${api}/api/v1${path}`, {
        ...init,
        cache: "no-store",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...init.headers,
        },
      });
      if (!response.ok) {
        const detail =
          response.status === 403
            ? "You do not have access to manage staff in this scope."
            : "The staff request could not be completed.";
        throw new Error(detail);
      }
      return response.status === 204 ? undefined : response.json();
    },
    [api],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [staffRows, invitationRows] = await Promise.all([
        request(`${root}/staff`),
        request(`${root}/invitations`),
      ]);
      setStaff(staffRows as StaffMember[]);
      setInvitations(invitationRows as Invitation[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Staff could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [request, root]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(`${root}/invitations`, {
        method: "POST",
        body: JSON.stringify({
          email,
          roleKey: branchId ? "BRANCH_MANAGER" : roleKey,
          expiresInDays: Number(expiresInDays),
        }),
      });
      setEmail("");
      setMessage("Invitation queued for local email delivery.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The invitation could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function invitationAction(invitation: Invitation, action: "resend" | "revoke" | "cancel") {
    if (
      action !== "resend" &&
      !window.confirm(
        `${action === "revoke" ? "Revoke" : "Cancel"} the invitation for ${invitation.invitedEmail}?`,
      )
    )
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(`${root}/invitations/${encodeURIComponent(invitation.id)}/${action}`, {
        method: "POST",
      });
      setMessage(
        `Invitation ${action === "resend" ? "resent" : action === "revoke" ? "revoked" : "cancelled"}.`,
      );
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The invitation could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeMember(member: StaffMember) {
    if (!window.confirm(`Remove ${member.email} from this ${branchId ? "branch" : "supplier"}?`))
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(`${root}/staff/${encodeURIComponent(member.userId)}`, { method: "DELETE" });
      setMessage("Membership revoked.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Membership could not be revoked.");
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(member: StaffMember, nextRole: string) {
    if (!nextRole || nextRole === member.roles?.[0]?.key) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(`${root}/staff/${encodeURIComponent(member.userId)}/role`, {
        method: "PATCH",
        body: JSON.stringify({ roleKey: nextRole }),
      });
      setMessage("Membership role updated.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The role could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  const roleOptions = branchId ? [["BRANCH_MANAGER", "Branch manager"]] : supplierRoles;

  return (
    <section
      className="operations-card staff-panel"
      id={branchId ? undefined : "staff"}
      aria-labelledby={`staff-heading-${branchId ?? supplierId}`}
    >
      <div className="operations-section-heading">
        <div>
          <p className="eyebrow">People and access</p>
          <h2 id={`staff-heading-${branchId ?? supplierId}`}>
            {branchName ? `${branchName} personnel` : "Staff and invitations"}
          </h2>
        </div>
      </div>
      {error && (
        <p className="form-message form-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="form-message form-success" role="status">
          {message}
        </p>
      )}
      <form
        className="operations-form operations-form-grid"
        onSubmit={(event) => void createInvitation(event)}
      >
        <label>
          Staff email address
          <input
            autoComplete="email"
            maxLength={320}
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        <label>
          Role
          <select
            disabled={Boolean(branchId)}
            onChange={(event) => setRoleKey(event.target.value)}
            value={branchId ? "BRANCH_MANAGER" : roleKey}
          >
            {roleOptions.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Invitation expires in
          <select onChange={(event) => setExpiresInDays(event.target.value)} value={expiresInDays}>
            {[1, 3, 7, 14, 30].map((days) => (
              <option key={days} value={days}>
                {days} days
              </option>
            ))}
          </select>
        </label>
        <button className="button button-primary" disabled={busy} type="submit">
          Invite staff
        </button>
      </form>

      <h3>Current memberships</h3>
      {loading ? (
        <p role="status">Loading staff…</p>
      ) : staff.length === 0 ? (
        <p className="operations-copy">No staff memberships are recorded for this scope.</p>
      ) : (
        <ul className="operations-list">
          {staff.map((member) => {
            const name = [member.firstName, member.lastName].filter(Boolean).join(" ");
            const roles =
              member.roles ??
              (member.roleKey
                ? [{ key: member.roleKey, name: member.roleName ?? member.roleKey }]
                : []);
            return (
              <li className="operations-list-item staff-row" key={member.userId}>
                <div>
                  <strong>{name || member.email}</strong>
                  <p>{member.email}</p>
                  <p>
                    {roles.map((role) => role.name).join(", ") || "No role"}
                    {member.branchName ? ` · ${member.branchName}` : ""}
                  </p>
                  {member.branchAssignments?.length ? (
                    <p>
                      Branches:{" "}
                      {member.branchAssignments
                        .map((assignment) => `${assignment.branchName} (${assignment.roleKey})`)
                        .join(", ")}
                    </p>
                  ) : null}
                  <p>
                    Joined {new Date(member.joinedAt).toLocaleDateString()} · {member.status}
                  </p>
                </div>
                <div className="staff-actions">
                  {!branchId &&
                    member.status === "ACTIVE" &&
                    roles.every((role) => role.key !== "SUPPLIER_OWNER") && (
                      <label>
                        Change role
                        <select
                          aria-label={`Change role for ${member.email}`}
                          disabled={busy}
                          onChange={(event) => void changeRole(member, event.target.value)}
                          value={roles[0]?.key ?? ""}
                        >
                          <option value="" disabled>
                            Select a role
                          </option>
                          {supplierRoles
                            .filter(([key]) => key !== "SUPPLIER_ADMIN")
                            .map(([key, label]) => (
                              <option key={key} value={key}>
                                {label}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                  {member.status === "ACTIVE" && (
                    <button
                      className="button button-quiet"
                      disabled={busy}
                      onClick={() => void revokeMember(member)}
                      type="button"
                    >
                      Revoke access
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h3>Invitation history</h3>
      {loading ? (
        <p role="status">Loading invitation history…</p>
      ) : invitations.length === 0 ? (
        <p className="operations-copy">No invitations have been sent.</p>
      ) : (
        <ul className="operations-list">
          {invitations.map((invitation) => (
            <li className="operations-list-item staff-row" key={invitation.id}>
              <div>
                <strong>{invitation.invitedEmail}</strong>
                <p>
                  {invitation.roleName}
                  {invitation.branchName ? ` · ${invitation.branchName}` : ""}
                </p>
                <p>
                  {invitation.status} · expires {new Date(invitation.expiresAt).toLocaleString()}
                </p>
                <p>Created {new Date(invitation.createdAt).toLocaleDateString()}</p>
              </div>
              {invitation.status === "PENDING" && (
                <div className="staff-actions">
                  <button
                    className="button button-secondary"
                    disabled={busy}
                    onClick={() => void invitationAction(invitation, "resend")}
                    type="button"
                  >
                    Resend
                  </button>
                  <button
                    className="button button-quiet"
                    disabled={busy}
                    onClick={() => void invitationAction(invitation, "revoke")}
                    type="button"
                  >
                    Revoke
                  </button>
                  <button
                    className="button button-quiet"
                    disabled={busy}
                    onClick={() => void invitationAction(invitation, "cancel")}
                    type="button"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
