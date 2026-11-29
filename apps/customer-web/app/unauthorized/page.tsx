import Link from "next/link";
import { ErrorState } from "@aelpg/ui";

export default function UnauthorizedPage() {
  return (
    <main className="auth-shell">
      <ErrorState
        className="unauthorized-state"
        description="Your account can only open pages and records allowed by its current permissions."
        illustration="accessDenied"
        title="You do not have access to this area."
        action={
          <Link className="button button-primary" href="/account">
            Return to your account
          </Link>
        }
      />
    </main>
  );
}
