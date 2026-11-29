"use client";

import { FormEvent, useState } from "react";
import { requestAuthenticatedApi } from "@/lib/browser-api";

type Profile = {
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
  preferredLanguage: "en" | "fil";
};

export function ProfileForm({ profile }: { profile: Profile }) {
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl ?? "");
  const [preferredLanguage, setPreferredLanguage] = useState(profile.preferredLanguage);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await requestAuthenticatedApi("/profile", {
        method: "PATCH",
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phoneNumber: phoneNumber.trim() || null,
          avatarUrl: avatarUrl.trim() || null,
          preferredLanguage,
        }),
      });
      setMessage("Your profile has been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your profile could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="profile-form" onSubmit={save}>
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
      <label>
        Phone number <span className="field-hint">Optional</span>
        <input
          autoComplete="tel"
          maxLength={32}
          onChange={(event) => setPhoneNumber(event.target.value)}
          value={phoneNumber}
        />
      </label>
      <label>
        Avatar image URL <span className="field-hint">Optional, HTTPS only</span>
        <input
          onChange={(event) => setAvatarUrl(event.target.value)}
          type="url"
          value={avatarUrl}
        />
      </label>
      <label>
        Preferred language
        <select
          onChange={(event) => setPreferredLanguage(event.target.value as "en" | "fil")}
          value={preferredLanguage}
        >
          <option value="en">English</option>
          <option value="fil">Filipino</option>
        </select>
      </label>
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
      <button className="button button-primary" disabled={busy} type="submit">
        {busy ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
