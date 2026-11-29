import Link from "next/link";
import { AuthPageFrame } from "@aelpg/ui";
import { VerifyEmailForm } from "../auth/verify-email-form";

export default function VerifyEmailPage() {
  return (
    <main className="auth-shell">
      <AuthPageFrame illustration="emailVerification">
        <section className="auth-card" aria-labelledby="verify-title">
          <p className="eyebrow">One more step</p>
          <h1 id="verify-title">Verify your email</h1>
          <p className="auth-description">
            Open the link in the message from AeLPG to confirm your address. You can request another
            link below.
          </p>
          <VerifyEmailForm />
          <div className="auth-links">
            <Link href="/sign-in">Back to sign in</Link>
          </div>
        </section>
      </AuthPageFrame>
    </main>
  );
}
