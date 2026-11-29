"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(true);
    const { data } = await supabase.auth.getSession();
    let providerRevoked = true;
    if (data.session?.access_token) {
      try {
        const response = await fetch(
          new URL(
            "/api/v1/auth/logout",
            process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000",
          ),
          {
            method: "POST",
            headers: { Authorization: `Bearer ${data.session.access_token}` },
            cache: "no-store",
          },
        );
        providerRevoked = response.ok;
      } catch {
        providerRevoked = false;
      }
    }
    const { error: localError } = await supabase.auth.signOut({ scope: "local" });
    if (localError) {
      setBusy(false);
      setError("This device could not clear its session. Try again.");
      return;
    }
    router.replace(providerRevoked ? "/sign-in" : "/sign-in?logout=local-only");
    router.refresh();
  }

  return (
    <div className="sign-out-control">
      <button className="button button-quiet" disabled={busy} onClick={signOut} type="button">
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
