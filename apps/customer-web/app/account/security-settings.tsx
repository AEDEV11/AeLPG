"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { Factor } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function SecuritySettings() {
  const router = useRouter();
  const [factor, setFactor] = useState<Pick<Factor, "id" | "factor_type" | "status"> | null>(null);
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [code, setCode] = useState("");
  const [aal, setAal] = useState("aal1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const [{ data: factors }, { data: assurance }] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      if (!active) return;
      setFactor(factors?.totp.find((item) => item.status === "verified") ?? null);
      setAal(assurance?.currentLevel ?? "aal1");
    })();
    return () => {
      active = false;
    };
  }, []);

  async function enroll() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setError("Authentication is not configured.");
    setBusy(true);
    setError("");
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "AeLPG authenticator",
      });
      if (enrollError) throw enrollError;
      setFactor({ id: data.id, factor_type: "totp", status: "unverified" });
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: data.id,
      });
      if (challengeError) throw challengeError;
      setChallengeId(challenge.id);
      setMessage(
        "Scan the QR code with an authenticator app, then enter its current six digit code.",
      );
    } catch {
      setError("MFA setup could not be started. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !factor) return;
    setBusy(true);
    setError("");
    try {
      let activeChallengeId = challengeId;
      if (!activeChallengeId) {
        const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
          factorId: factor.id,
        });
        if (challengeError) throw challengeError;
        activeChallengeId = challenge.id;
      }
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: factor.id,
        challengeId: activeChallengeId,
        code: code.trim(),
      });
      if (verifyError) throw verifyError;
      setAal("aal2");
      setQrCode("");
      setSecret("");
      setChallengeId("");
      setCode("");
      setMessage(
        "Authenticator verification succeeded. Sensitive account actions now require this second factor.",
      );
      router.refresh();
    } catch {
      setError("That code could not be verified. Check the time on your device and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="security-panel" aria-labelledby="mfa-title">
      <div className="security-status">
        <span className="status-dot" aria-hidden="true" />
        <span>
          Current session assurance: <strong>{aal.toUpperCase()}</strong>
        </span>
      </div>
      <h2 id="mfa-title">Authenticator app</h2>
      <p>
        Use a time based one time password app. AeLPG requires a verified second factor for
        privileged administration.
      </p>
      {factor ? (
        <p className="form-success" role="status">
          An authenticator is enrolled on this account.
        </p>
      ) : (
        <button className="button button-secondary" disabled={busy} onClick={enroll} type="button">
          Set up authenticator
        </button>
      )}
      {qrCode && (
        <div className="totp-setup">
          <Image
            alt="QR code for authenticator app enrollment"
            height={192}
            src={qrCode}
            unoptimized
            width={192}
          />
          <p>If you cannot scan the QR code, enter this setup key manually:</p>
          <code>{secret}</code>
        </div>
      )}
      {factor && aal !== "aal2" && (
        <form
          className="resend-form"
          onSubmit={(event) => {
            event.preventDefault();
            void verify();
          }}
        >
          <label>
            Six digit authenticator code
            <input
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              onChange={(event) => setCode(event.target.value)}
              pattern="[0-9]{6}"
              required
              value={code}
            />
          </label>
          <button className="button button-primary" disabled={busy} type="submit">
            {busy ? "Verifying…" : "Verify code"}
          </button>
        </form>
      )}
      {error && (
        <p className="form-message form-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="form-message form-success" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
