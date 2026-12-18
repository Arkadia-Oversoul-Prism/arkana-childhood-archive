"use client";

import { FormEvent, useState } from "react";

export function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to open the archive.");
      window.location.reload();
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  return <main className="gate">
    <div className="gate-card">
      <div className="monogram">A</div>
      <p className="eyebrow">A PRIVATE FAMILY COLLECTION</p>
      <h1>Her story,<br/><em>as it unfolds.</em></h1>
      <p className="muted gate-copy">A home for the little moments, the big milestones, and everything in between.</p>
      <form onSubmit={submit}>
        <label htmlFor="family-password">Family access phrase</label>
        <input id="family-password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="Enter your family phrase"/>
        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? "Opening your archive…" : "Enter the archive"} <span>↗</span></button>
      </form>
      <p className="gate-foot">A little life. Held with love.</p>
    </div>
  </main>;
}
