import { Suspense } from "react";
import { AuthPageFrame, LoadingState } from "@aelpg/ui";
import { AuthForm } from "../auth/auth-form";

export default function ForgotPasswordPage() {
  return (
    <main className="auth-shell">
      <AuthPageFrame illustration="passwordRecovery">
        <Suspense fallback={<LoadingState label="Loading recovery…" />}>
          <AuthForm mode="forgot-password" />
        </Suspense>
      </AuthPageFrame>
    </main>
  );
}
