import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo } from "@aelpg/ui";
import { fetchAuthenticatedApi } from "@/lib/api";
import { SecuritySettings } from "../../security-settings";
import { SignOutButton } from "../../sign-out-button";

export const dynamic = "force-dynamic";

export default async function SecurityPage() {
  const me = await fetchAuthenticatedApi<{
    user: { emailVerified: boolean };
    profile: { accountStatus: string } | null;
  }>("/auth/me");
  if (!me.user.emailVerified || !me.profile) redirect("/verify-email");
  return (
    <main className="account-shell">
      <header className="account-header">
        <Link aria-label="AeLPG account home" className="brand-lockup" href="/account">
          <BrandLogo alt="AeLPG" className="account-brand-logo" />
        </Link>
        <SignOutButton />
      </header>
      <section className="account-card" aria-labelledby="security-title">
        <p className="eyebrow">Account settings</p>
        <h1 id="security-title">Security</h1>
        <SecuritySettings />
        <nav className="account-links" aria-label="More settings">
          <Link href="/account/settings">Profile</Link>
          <Link href="/account">Back to account</Link>
        </nav>
      </section>
    </main>
  );
}
