import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo } from "@aelpg/ui";
import { fetchAuthenticatedApi } from "@/lib/api";
import { SignOutButton } from "./sign-out-button";

export const dynamic = "force-dynamic";

type AuthMe = {
  user: { id: string; email: string; emailVerified: boolean };
  profile: { firstName: string; lastName: string; accountStatus: string } | null;
};

export default async function AccountPage() {
  const me = await fetchAuthenticatedApi<AuthMe>("/auth/me");
  if (!me.user.emailVerified || !me.profile) redirect("/verify-email");
  if (me.profile.accountStatus !== "ACTIVE") {
    return (
      <main className="account-shell">
        <section className="account-card">
          <p className="eyebrow">Account status</p>
          <h1>Account access is paused</h1>
          <p>Contact AeLPG support if you believe this status is incorrect.</p>
          <SignOutButton />
        </section>
      </main>
    );
  }

  return (
    <main className="account-shell">
      <header className="account-header">
        <Link aria-label="AeLPG home" className="brand-lockup" href="/">
          <BrandLogo alt="AeLPG" className="account-brand-logo" />
        </Link>
        <SignOutButton />
      </header>
      <section className="account-card" aria-labelledby="account-title">
        <p className="eyebrow">Customer account</p>
        <h1 id="account-title">Welcome, {me.profile.firstName}</h1>
        <p className="account-email">{me.user.email}</p>
        <p className="auth-description">
          Your AeLPG account is ready. Ordering is not available yet.
        </p>
        <nav className="account-links" aria-label="Account settings">
          <Link className="button button-secondary" href="/account/settings">
            Profile and settings
          </Link>
          <Link className="button button-secondary" href="/account/settings/security">
            Security and MFA
          </Link>
        </nav>
      </section>
    </main>
  );
}
