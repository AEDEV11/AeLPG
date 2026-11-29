import { Suspense } from "react";
import { AuthPageFrame, LoadingState } from "@aelpg/ui";
import { AuthForm } from "../auth/auth-form";

export default function SignUpPage() {
  return (
    <main className="auth-shell">
      <AuthPageFrame illustration="customerRegister">
        <Suspense fallback={<LoadingState label="Loading registration…" />}>
          <AuthForm mode="sign-up" />
        </Suspense>
      </AuthPageFrame>
    </main>
  );
}
