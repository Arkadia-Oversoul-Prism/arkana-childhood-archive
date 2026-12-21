"use client";

import { FormEvent, useState } from "react";

export function Login() {
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Unable to open the archive.");
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <main className="gate">
      <div className="gate-card">
        <div className="monogram" aria-hidden="true">A</div>
        <p className="eyebrow">A private family collection</p>
        <h1>
          Her story,
          <br />
          <em>as it unfolds.</em>
        </h1>
        <p className="gate-copy">
          A quiet reading room for the photographs, films, sounds and memories of a childhood — kept privately
          in the family Dropbox.
        </p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="family-password">
            Family access phrase
          </label>
          <input
            id="family-password"
            name="password"
            className="input"
            type={reveal ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            placeholder="Enter your family phrase"
            aria-describedby={error ? "login-error" : undefined}
            aria-invalid={error ? true : undefined}
          />
          <label className="checkline" style={{ marginTop: 8 }}>
            <input type="checkbox" checked={reveal} onChange={(event) => setReveal(event.target.checked)} />
            Show phrase
          </label>
          {error ? (
            <p className="form-error" id="login-error" role="alert">
              {error}
            </p>
          ) : null}
          <button className="button block" type="submit" disabled={busy || password.length === 0} style={{ marginTop: 14 }}>
            <span>{busy ? "Opening your archive…" : "Enter the archive"}</span>
            <span aria-hidden="true">↗</span>
          </button>
        </form>
        <p className="gate-foot">A little life. Held with love.</p>
      </div>
    </main>
  );
}
