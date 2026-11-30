"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type AuthMode = "sign-in" | "sign-up" | "forgot-password" | "reset-password";

const titles: Record<AuthMode, string> = {
  "sign-in": "Sign in to AeLPG",
  "sign-up": "Create your account",
  "forgot-password": "Reset your password",
  "reset-password": "Choose a new password",
};

function hasControlCharacter(value: string): boolean {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
}

function safeNextPath(value: string | null): string {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    hasControlCharacter(value)
  ) {
    return "/account";
  }
  try {
    const base = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin);
    const candidate = new URL(value, base);
    return candidate.origin === base.origin
      ? `${candidate.pathname}${candidate.search}${candidate.hash}`
      : "/account";
  } catch {
    return "/account";
  }
}

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const logoutNotice =
    mode === "sign-in" && searchParams.get("logout") === "local-only"
      ? "You were signed out on this device, but server-side session revocation could not be confirmed."
      : "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Account services are not configured in this environment.");
      const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
      const redirectTo = `${siteOrigin}/auth/callback?next=${encodeURIComponent(
        mode === "forgot-password"
          ? "/auth/reset-password"
          : safeNextPath(searchParams.get("next")),
      )}`;

      if (mode === "sign-in") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError)
          throw new Error(
            "Email or password is incorrect, or the account still needs verification.",
          );
        router.replace(safeNextPath(searchParams.get("next")));
        router.refresh();
        return;
      }

      if (mode === "sign-up") {
        if (
          password.length < 12 ||
          !/[a-z]/.test(password) ||
          !/[A-Z]/.test(password) ||
          !/\d/.test(password)
        ) {
          throw new Error(
            "Use at least 12 characters with an uppercase letter, lowercase letter, and number.",
          );
        }
        const { error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: { first_name: firstName.trim(), last_name: lastName.trim() },
          },
        });
        if (authError)
          throw new Error("We couldn't create the account. Check the details and try again.");
        setMessage(
          "If this address is eligible, a verification link is on its way. Check your inbox.",
        );
        return;
      }

      if (mode === "forgot-password") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        if (authError)
          throw new Error("We couldn't send the recovery message. Please try again shortly.");
        setMessage(
          "If an account matches that address, password recovery instructions are on their way.",
        );
        return;
      }

      if (password !== confirmPassword) throw new Error("The passwords do not match.");
      if (
        password.length < 12 ||
        !/[a-z]/.test(password) ||
        !/[A-Z]/.test(password) ||
        !/\d/.test(password)
      ) {
        throw new Error(
          "Use at least 12 characters with an uppercase letter, lowercase letter, and number.",
        );
      }
      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError)
        throw new Error(
          "The password could not be updated. Request a new recovery link and try again.",
        );
      router.replace("/account");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <p className="eyebrow">AeLPG account</p>
      <h1 id="auth-title">{titles[mode]}</h1>
      <p className="auth-description">
        {mode === "sign-up" && "Create an account to manage your AeLPG profile."}
        {mode === "sign-in" && "Use your verified email address to continue."}
        {mode === "forgot-password" &&
          "We’ll send a recovery link if the address matches an account."}
        {mode === "reset-password" && "Choose a strong password you have not used elsewhere."}
      </p>

      <form onSubmit={submit} noValidate>
        {mode === "sign-up" && (
          <div className="form-row">
            <label>
              First name
              <input
                autoComplete="given-name"
                maxLength={80}
                onChange={(event) => setFirstName(event.target.value)}
                required
                value={firstName}
              />
            </label>
            <label>
              Last name
              <input
                autoComplete="family-name"
                maxLength={80}
                onChange={(event) => setLastName(event.target.value)}
                required
                value={lastName}
              />
            </label>
          </div>
        )}

        {mode !== "reset-password" && (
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
        )}

        {mode !== "forgot-password" && (
          <label>
            Password
            <input
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
            {mode !== "sign-in" && (
              <span className="field-hint">
                12 or more characters, with uppercase, lowercase, and a number.
              </span>
            )}
          </label>
        )}

        {mode === "reset-password" && (
          <label>
            Confirm new password
            <input
              autoComplete="new-password"
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              type="password"
              value={confirmPassword}
            />
          </label>
        )}

        {error && (
          <p className="form-message form-error" role="alert">
            {error}
          </p>
        )}
        {(message || logoutNotice) && (
          <p className="form-message form-success" role="status">
            {message || logoutNotice}
          </p>
        )}
        <button className="button button-primary form-submit" disabled={busy} type="submit">
          {busy
            ? "Working…"
            : mode === "sign-in"
              ? "Sign in"
              : mode === "sign-up"
                ? "Create account"
                : mode === "forgot-password"
                  ? "Send recovery link"
                  : "Save new password"}
        </button>
      </form>

      <div className="auth-links">
        {mode === "sign-in" && (
          <>
            <Link href="/forgot-password">Forgot password?</Link>
            <span>
              New to AeLPG? <Link href="/sign-up">Create an account</Link>
            </span>
          </>
        )}
        {mode === "sign-up" && (
          <span>
            Already registered? <Link href="/sign-in">Sign in</Link>
          </span>
        )}
        {mode === "forgot-password" && <Link href="/sign-in">Back to sign in</Link>}
        {mode === "reset-password" && <Link href="/sign-in">Back to sign in</Link>}
      </div>
    </section>
  );
}
