import { Suspense } from "react";
import { AuthPageFrame, LoadingState } from "@aelpg/ui";
import { AuthForm } from "../auth/auth-form";

export default function SignInPage() {
  return (
    <main className="auth-shell">
      <AuthPageFrame illustration="customerLogin">
        <Suspense fallback={<LoadingState label="Loading sign-in…" />}>
          <AuthForm mode="sign-in" />
        </Suspense>
      </AuthPageFrame>
    </main>
  );
}
