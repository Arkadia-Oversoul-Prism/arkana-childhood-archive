"use client";

import Link from "next/link";
import {
  FOLDER_STATUS_LABELS,
  formatBytes,
  formatShortDate,
  pluralize,
  type ArchiveOverview,
} from "@/lib/shared";

const FOLDER_LABELS: Record<string, string> = {
  photographs: "Photographs",
  video: "Films",
  audio: "Sounds",
  dailyMemories: "Daily memories",
  milestones: "Milestones",
  family: "Family",
  letters: "Letters",
  arkanaContributions: "Arkana's contributions",
  memoryIndex: "Memory index",
};

const FOLDER_DESCRIPTIONS: Record<string, string> = {
  photographs: "Stills and scans",
  video: "Moving memories",
  audio: "Voice and sound",
  dailyMemories: "Written days",
  milestones: "Firsts and thresholds",
  family: "The people around her",
  letters: "Letters kept for later",
  arkanaContributions: "Her own additions",
  memoryIndex: "A guide to the collection",
};

const FOLDER_LINKS: Record<string, string> = {
  photographs: "/gallery",
  video: "/films",
  audio: "/films",
};

export function ArchiveView({ overview }: { overview: ArchiveOverview }) {
  const available = overview.folders.filter((folder) => folder.status === "ok").length;
  const missing = overview.folders.filter((folder) => folder.status === "missing").length;
  const failed = overview.folders.filter((folder) => folder.status === "error").length;
  const empty = overview.folders.filter((folder) => folder.status === "empty").length;

  return (
    <section className="section" aria-labelledby="archive-heading">
      <div className="page-head">
        <div>
          <p className="eyebrow">The archive itself</p>
          <h2 className="h2" id="archive-heading">Archive &amp; preservation</h2>
        </div>
        <span className="section-note">Read-only · nothing is moved</span>
      </div>

      {!overview.configured ? (
        <div className="notice error" role="alert">
          <strong>Dropbox is not configured in this deployment.</strong>
          <p>No archive data can be shown. The folders have not been created or changed.</p>
        </div>
      ) : null}

      {overview.warnings.length > 0 ? (
        <div className="notice warn">
          <strong>Some folders could not be read.</strong>
          <p>{overview.warnings.join(" · ")}</p>
        </div>
      ) : null}

      <section className="section" aria-labelledby="health-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">At a glance</p>
            <h3 className="h2" style={{ fontSize: 26 }} id="health-heading">Archive health</h3>
          </div>
          <span className="section-note">{overview.root}</span>
        </div>
        <div className="health-panel">
          <div className="health-grid">
            <div className="health-item">
              <b>{overview.mediaCounts.image}</b>
              <span>Photographs</span>
            </div>
            <div className="health-item">
              <b>{overview.mediaCounts.video}</b>
              <span>Films</span>
            </div>
            <div className="health-item">
              <b>{overview.mediaCounts.audio}</b>
              <span>Sounds</span>
            </div>
            <div className="health-item">
              <b>{overview.recordCount}</b>
              <span>Portable records</span>
            </div>
          </div>
          <p className="section-note" style={{ margin: 0 }}>
            {pluralize(available, "folder")} available · {empty} empty · {missing} not found · {failed} unavailable
          </p>
        </div>
      </section>

      <section className="section" aria-labelledby="folders-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Nine folders</p>
            <h3 className="h2" style={{ fontSize: 26 }} id="folders-heading">The archive folders</h3>
          </div>
          <span className="section-note">A missing folder is never shown as empty</span>
        </div>

        <div className="archive-grid">
          {overview.folders.map((folder) => (
            <div className="folder-card" key={folder.key}>
              <div className="folder-card-head">
                <b>{FOLDER_LABELS[folder.key] ?? folder.name}</b>
                <span className={`status-pill status-${folder.status}`}>
                  <span className="status-dot" aria-hidden="true" />
                  {FOLDER_STATUS_LABELS[folder.status]}
                </span>
              </div>
              <small className="folder-path">{folder.name}</small>
              <small>{FOLDER_DESCRIPTIONS[folder.key] ?? "Archive folder"}</small>
              <small>
                {folder.status === "ok"
                  ? pluralize(folder.count, "file")
                  : folder.status === "empty"
                    ? "No files yet"
                    : folder.status === "missing"
                      ? "Not present in Dropbox"
                      : "Temporarily unavailable"}
              </small>
              {folder.entries.length > 0 ? (
                <div style={{ marginTop: 6 }}>
                  {folder.entries.slice(0, 3).map((entry) => (
                    <div className="file-row" key={entry.path} style={{ fontSize: 11.5 }}>
                      <span>{entry.name}</span>
                      <span>{entry.modified ? formatShortDate(entry.modified) : ""}</span>
                    </div>
                  ))}
                </div>
              ) : null}
              {FOLDER_LINKS[folder.key] ? (
                <Link href={FOLDER_LINKS[folder.key]} className="text-link" style={{ fontSize: 11.5, marginTop: 6 }}>
                  Open in the collection
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="recent-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Latest changes</p>
            <h3 className="h2" style={{ fontSize: 26 }} id="recent-heading">Recent additions</h3>
          </div>
          <span className="section-note">{overview.recent.length} shown</span>
        </div>
        {overview.recent.length === 0 ? (
          <div className="notice">
            <strong>No recent additions were reported.</strong>
            <p>Files will appear here as they are added to the family Dropbox.</p>
          </div>
        ) : (
          <div>
            {overview.recent.map((entry) => (
              <div className="file-row" key={`${entry.folderKey}:${entry.path}`}>
                <span>
                  {entry.name}
                  <span className="section-note" style={{ marginLeft: 8 }}>{entry.folder}</span>
                </span>
                <span>
                  {[entry.modified ? formatShortDate(entry.modified) : "", formatBytes(entry.size)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="notice">
        <strong>Originals remain independently accessible.</strong>
        <p>
          This application lists, plays and writes into the family Dropbox. It never deletes, moves, renames or
          overwrites an original file. If this application were unavailable, the archive would remain readable
          directly in Dropbox.
        </p>
      </div>
    </section>
  );
}
