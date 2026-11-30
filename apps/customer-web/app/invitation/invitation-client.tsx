"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Invitation = {
  status: "PENDING" | "INVALID" | "EXPIRED";
  supplierName?: string;
  branchName?: string | null;
  roleName?: string;
  scope?: "SUPPLIER" | "BRANCH";
  expiresAt?: string;
};

const TOKEN_KEY = "aelpg.pending-invitation-token";

export function InvitationClient() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const fragmentToken = window.location.hash.slice(1);
    const candidate = fragmentToken || window.sessionStorage.getItem(TOKEN_KEY) || "";
    if (fragmentToken) {
      window.sessionStorage.setItem(TOKEN_KEY, fragmentToken);
      window.history.replaceState(null, "", "/invitation");
    }
    if (!/^[A-Za-z0-9_-]{43}$/.test(candidate)) {
      setError(
        "This invitation link is incomplete or invalid. Ask the supplier to send a new one.",
      );
      setLoading(false);
      return;
    }
    setToken(candidate);
    void resolve(candidate);
    // The token is intentionally read from the fragment so it is never sent in the page request.
  }, []);

  async function resolve(value: string) {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/v1/invitations/resolve`,
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ token: value }),
        },
      );
      if (!response.ok) throw new Error("The invitation could not be checked. Try again later.");
      const result = (await response.json()) as Invitation;
      setInvitation(result);
      if (result.status === "INVALID") setError("This invitation is no longer available.");
      if (result.status === "EXPIRED")
        setError("This invitation has expired. Ask the supplier to send a new one.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The invitation could not be checked.");
    } finally {
      setLoading(false);
    }
  }

  async function respond(action: "accept" | "decline") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Account services are not configured.");
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        router.push(`/sign-in?next=${encodeURIComponent("/invitation")}`);
        return;
      }
      const accessToken = sessionData.session.access_token;
      const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
      const profileResponse = await fetch(`${baseUrl}/api/v1/auth/me`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      });
      if (!profileResponse.ok)
        throw new Error("Sign in with a verified, active AeLPG account to continue.");
      const response = await fetch(`${baseUrl}/api/v1/invitations/${action}`, {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) {
        if (response.status === 403)
          throw new Error("Sign in with the verified email address that received this invitation.");
        if (response.status === 410) throw new Error("This invitation has expired.");
        throw new Error(
          "The invitation could not be processed. It may have been withdrawn or used already.",
        );
      }
      const result = (await response.json()) as {
        supplierId?: string;
        branchId?: string | null;
        accepted?: boolean;
        declined?: boolean;
      };
      window.sessionStorage.removeItem(TOKEN_KEY);
      if (action === "accept" && result.supplierId) {
        setMessage("Your supplier membership is active.");
        router.replace(
          result.branchId
            ? `/partner/${encodeURIComponent(result.supplierId)}/branches/${encodeURIComponent(result.branchId)}/staff`
            : `/partner/${encodeURIComponent(result.supplierId)}#staff`,
        );
        return;
      }
      setMessage("You declined this supplier invitation.");
      setInvitation({ status: "INVALID" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="invitation-shell">
      <section className="auth-card invitation-card" aria-labelledby="invitation-title">
        <p className="eyebrow">AeLPG supplier team</p>
        <h1 id="invitation-title">Supplier invitation</h1>
        {loading ? (
          <p role="status">Checking this invitation…</p>
        ) : invitation?.status === "PENDING" ? (
          <>
            <p>
              You have been invited to join <strong>{invitation.supplierName}</strong>
              {invitation.branchName ? (
                <>
                  {" "}
                  at <strong>{invitation.branchName}</strong>
                </>
              ) : (
                ""
              )}{" "}
              as <strong> {invitation.roleName}</strong>.
            </p>
            {invitation.expiresAt && (
              <p className="field-hint">
                Expires {new Date(invitation.expiresAt).toLocaleString()}.
              </p>
            )}
            <p>
              Sign in or create an account using the invited email address. Your membership starts
              only after you accept.
            </p>
            <div className="invitation-actions">
              <button
                className="button button-primary"
                disabled={busy}
                onClick={() => void respond("accept")}
                type="button"
              >
                Accept invitation
              </button>
              <button
                className="button button-secondary"
                disabled={busy}
                onClick={() => void respond("decline")}
                type="button"
              >
                Decline
              </button>
            </div>
            <p className="auth-links">
              <Link href={`/sign-in?next=${encodeURIComponent("/invitation")}`}>Sign in</Link>
              {" · "}
              <Link href={`/sign-up?next=${encodeURIComponent("/invitation")}`}>
                Create an account
              </Link>
            </p>
          </>
        ) : (
          <p>
            The invitation details are unavailable. Contact the supplier if you expected an
            invitation.
          </p>
        )}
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
      </section>
    </main>
  );
}
