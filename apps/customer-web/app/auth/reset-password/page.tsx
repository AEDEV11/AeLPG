import { Suspense } from "react";
import { AuthPageFrame, LoadingState } from "@aelpg/ui";
import { AuthForm } from "../auth-form";

export default function ResetPasswordPage() {
  return (
    <main className="auth-shell">
      <AuthPageFrame illustration="passwordRecovery">
        <Suspense fallback={<LoadingState label="Loading password reset…" />}>
          <AuthForm mode="reset-password" />
        </Suspense>
      </AuthPageFrame>
    </main>
  );
}
