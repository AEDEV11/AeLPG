"use client";

import { FormEvent, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function VerifyEmailForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setMessage("Account services are not configured in this environment.");
      setBusy(false);
      return;
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/account` },
    });
    setMessage(
      error
        ? "If this address is eligible, a verification link will be sent."
        : "If this address is eligible, a verification link will be sent.",
    );
    setBusy(false);
  }

  return (
    <form className="resend-form" onSubmit={resend}>
      <label>
        Email address
        <input
          autoComplete="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </label>
      <button className="button button-secondary" disabled={busy} type="submit">
        {busy ? "Sending…" : "Resend verification link"}
      </button>
      {message && (
        <p className="form-message" role="status">
          {message}
        </p>
      )}
    </form>
  );
}
