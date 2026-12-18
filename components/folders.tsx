"use client";

import { useCallback, useEffect, useState } from "react";
import { FolderIcon } from "@/components/icons";
import { formatBytes, formatShortDate } from "@/lib/shared";

type FolderKey =
  | "photographs"
  | "video"
  | "audio"
  | "dailyMemories"
  | "milestones"
  | "family"
  | "letters"
  | "arkanaContributions"
  | "memoryIndex";

const FOLDERS: { key: FolderKey; name: string; description: string }[] = [
  { key: "photographs", name: "02_PHOTOGRAPHS", description: "Stills and scans" },
  { key: "video", name: "03_VIDEO", description: "Moving memories" },
  { key: "audio", name: "04_AUDIO", description: "Voice and sound" },
  { key: "dailyMemories", name: "05_DAILY_MEMORIES", description: "Written days" },
  { key: "milestones", name: "06_MILESTONES", description: "Firsts and thresholds" },
  { key: "family", name: "07_FAMILY", description: "The people around her" },
  { key: "letters", name: "08_LETTERS", description: "Letters kept for later" },
  { key: "arkanaContributions", name: "09_ARKANA_CONTRIBUTIONS", description: "Her own additions" },
  { key: "memoryIndex", name: "10_MEMORY_INDEX", description: "A guide to the collection" },
];

type Contents = {
  key: string;
  name: string;
  path: string;
  entries: { name: string; path: string; isFolder: boolean; size: number | null; modified: string | null }[];
};

export function Folders() {
  const [active, setActive] = useState<FolderKey | null>(null);
  const [contents, setContents] = useState<Contents | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const open = useCallback(async (key: FolderKey) => {
    setActive(key);
    setLoading(true);
    setError("");
    setContents(null);
    try {
      const response = await fetch(`/api/folders?key=${encodeURIComponent(key)}`);
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "That folder could not be read.");
      setContents(data as Contents);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That folder could not be read.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void open("memoryIndex");
  }, [open]);

  return (
    <section className="section" aria-labelledby="folders-heading">
      <div className="section-head">
        <div>
          <p className="eyebrow">The archive itself</p>
          <h2 id="folders-heading">Folders in Dropbox</h2>
        </div>
        <span className="section-note">Read-only · nothing is moved</span>
      </div>

      <div className="folder-grid">
        {FOLDERS.map((folder) => (
          <button
            key={folder.key}
            type="button"
            className="folder-card"
            onClick={() => open(folder.key)}
            aria-pressed={active === folder.key}
          >
            <FolderIcon size={18} />
            <b>{folder.name}</b>
            <small>{folder.description}</small>
          </button>
        ))}
      </div>

      <div style={{ marginTop: 26 }}>
        {loading ? <p className="state">Opening {active}…</p> : null}
        {error ? (
          <div className="notice error" role="alert">
            <strong>That folder is not available.</strong>
            <p>{error}</p>
          </div>
        ) : null}
        {contents && !loading ? (
          <>
            <div className="section-head">
              <div>
                <p className="eyebrow">{contents.path}</p>
                <h2 style={{ fontSize: 24 }}>{contents.name}</h2>
              </div>
              <span className="section-note">{contents.entries.length} entries</span>
            </div>
            {contents.entries.length === 0 ? (
              <div className="empty">
                <div className="glyph" aria-hidden="true">□</div>
                <h3>This folder is empty.</h3>
                <p>Nothing has been placed here yet. The folder itself remains untouched.</p>
              </div>
            ) : (
              <div>
                {contents.entries.map((entry) => (
                  <div className="folder-file" key={entry.path}>
                    <span>
                      {entry.isFolder ? "▸ " : ""}
                      {entry.name}
                    </span>
                    <span>
                      {entry.isFolder
                        ? "Folder"
                        : [formatShortDate(entry.modified), formatBytes(entry.size)].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
