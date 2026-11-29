import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandLogo } from "@aelpg/ui";
import { fetchAuthenticatedApi } from "@/lib/api";
import { ProfileForm } from "../profile-form";
import { SignOutButton } from "../sign-out-button";

export const dynamic = "force-dynamic";

type Profile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
  accountStatus: string;
  preferredLanguage: "en" | "fil";
};

export default async function AccountSettingsPage() {
  const me = await fetchAuthenticatedApi<{
    user: { emailVerified: boolean };
    profile: { accountStatus: string } | null;
  }>("/auth/me");
  if (!me.user.emailVerified || !me.profile) redirect("/verify-email");
  const profile = await fetchAuthenticatedApi<Profile>("/profile");
  return (
    <main className="account-shell">
      <header className="account-header">
        <Link aria-label="AeLPG account home" className="brand-lockup" href="/account">
          <BrandLogo alt="AeLPG" className="account-brand-logo" />
        </Link>
        <SignOutButton />
      </header>
      <section className="account-card" aria-labelledby="settings-title">
        <p className="eyebrow">Account settings</p>
        <h1 id="settings-title">Your profile</h1>
        <p className="account-email">{profile.email}</p>
        <ProfileForm profile={profile} />
        <nav className="account-links" aria-label="More settings">
          <Link href="/account/settings/security">Security and MFA</Link>
          <Link href="/account">Back to account</Link>
        </nav>
      </section>
    </main>
  );
}
