"use client";

import { useEffect, useState } from "react";

type Media = { name: string; path: string; kind: "image" | "video" | "other"; previewUrl: string | null; modified: string | null };

export function FamilySpace() {
  const [items, setItems] = useState<Media[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"all" | "photos" | "videos">("all");

  useEffect(() => {
    fetch("/api/media").then(async r => {
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "The Dropbox library could not be reached.");
      setItems(data.items || []);
    }).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const visible = items.filter(item => tab === "all" || (tab === "photos" ? item.kind === "image" : item.kind === "video"));
  const photos = items.filter(i => i.kind === "image").length;
  const videos = items.filter(i => i.kind === "video").length;

  async function logout() { await fetch("/api/auth/logout", { method: "POST" }); window.location.reload(); }

  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">A</span><span>ARKANA<small>THE CHILDHOOD ARCHIVE</small></span></a><button className="quiet-button" onClick={logout}>Leave archive ↗</button></header>
    <section className="welcome">
      <p className="eyebrow">A LIFE, BEAUTIFULLY KEPT</p>
      <h1>Her story, <em>as it unfolds.</em></h1>
      <p className="welcome-copy">Every photograph, every little voice, every moment worth keeping.</p>
      <div className="stats"><div><strong>{photos}</strong><span>Photographs</span></div><div><strong>{videos}</strong><span>Moving memories</span></div><div><strong>{items.length}</strong><span>Pieces of her story</span></div></div>
    </section>
    <section className="library">
      <div className="section-heading"><div><p className="eyebrow">THE COLLECTION</p><h2>Memory gallery</h2></div><span className="source-note">ORIGINALS PRESERVED IN DROPBOX</span></div>
      <nav className="filters" aria-label="Filter memories">
        {(["all","photos","videos"] as const).map(value => <button key={value} className={tab === value ? "filter active" : "filter"} onClick={() => setTab(value)}>{value === "all" ? "Everything" : value === "photos" ? "Photographs" : "Videos"}</button>)}
      </nav>
      {loading && <p className="state">Opening the family collection…</p>}
      {error && <div className="notice"><strong>The gallery is not connected yet.</strong><p>{error}</p><span>Dropbox credentials will be configured securely in the hosting environment.</span></div>}
      {!loading && !error && visible.length === 0 && <div className="empty"><span>✳</span><h3>The next memory starts here.</h3><p>Your Dropbox collection is connected, but this view has no items yet.</p></div>}
      <div className="gallery-grid">{visible.map(item => <a className="media-card" key={item.path} href={item.previewUrl || "#"} target="_blank" rel="noreferrer">
        {item.previewUrl && item.kind === "image" ? <img src={item.previewUrl} alt={item.name} loading="lazy"/> : <div className="media-placeholder">{item.kind === "video" ? "▶" : "✳"}</div>}
        <span className="media-meta"><strong>{item.name}</strong><small>{item.kind === "video" ? "VIDEO" : item.kind === "image" ? "PHOTOGRAPH" : "FILE"}</small></span>
      </a>)}</div>
    </section>
    <footer className="footer">Made with love. Preserved for a lifetime and beyond.</footer>
  </main>;
}
