"use client";

import Link from "next/link";
import { useArchive } from "@/components/archive-context";
import { FamilyIcon } from "@/components/icons";
import {
  CATEGORY_LABELS,
  FOLDER_STATUS_LABELS,
  contributorBreakdown,
  formatBytes,
  formatShortDate,
  pluralize,
  sortRecordsByDate,
  type FamilyFolderBundle,
} from "@/lib/shared";

export function FamilyView({ familyFolder }: { familyFolder: FamilyFolderBundle }) {
  const { records } = useArchive();
  const breakdown = contributorBreakdown(records);
  const familyRecords = sortRecordsByDate(records.filter((record) => record.category === "family"));

  return (
    <section className="section" aria-labelledby="family-heading">
      <div className="page-head">
        <div>
          <p className="eyebrow">The people around her</p>
          <h2 className="h2" id="family-heading">Family</h2>
        </div>
        <span className="section-note">Documented contributions only</span>
      </div>

      <div className="notice">
        <strong>Only what the family wrote down.</strong>
        <p>
          Contributors are taken from the records themselves. Relationships are never inferred, and no one is
          assigned to a photograph without a written record.
        </p>
      </div>

      <section className="section" aria-labelledby="contributors-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Who contributed</p>
            <h3 className="h2" style={{ fontSize: 26 }} id="contributors-heading">Contributors</h3>
          </div>
          <span className="section-note">
            {breakdown.contributors.length} {breakdown.contributors.length === 1 ? "person" : "people"}
          </span>
        </div>

        {breakdown.contributors.length === 0 ? (
          <div className="empty">
            <div className="glyph" aria-hidden="true">❧</div>
            <h3>No contributors are recorded yet.</h3>
            <p>When a memory is written, the person who wrote it is named on the record and appears here.</p>
          </div>
        ) : (
          <div className="family-grid">
            {breakdown.contributors.map((person) => {
              const personRecords = sortRecordsByDate(records.filter((record) => record.contributor === person.name));
              return (
                <article className="person-card" key={person.name}>
                  <div className="person-initial" aria-hidden="true">{person.name.charAt(0).toUpperCase()}</div>
                  <h3>{person.name}</h3>
                  <div className="person-stats">
                    <span>{pluralize(person.total, "record")}</span>
                    {person.media > 0 ? <span>{pluralize(person.media, "media link")}</span> : null}
                    {person.milestone > 0 ? <span>{pluralize(person.milestone, "milestone")}</span> : null}
                    {person.letter > 0 ? <span>{pluralize(person.letter, "letter")}</span> : null}
                  </div>
                  <div className="person-records">
                    {personRecords.slice(0, 3).map((record) => (
                      <Link key={record.id} href={`/memories?record=${record.id}`}>
                        {record.title} · {CATEGORY_LABELS[record.category]}
                      </Link>
                    ))}
                    {personRecords.length > 3 ? <span>and {personRecords.length - 3} more</span> : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {breakdown.unrecorded > 0 ? (
          <p className="section-note" style={{ marginTop: 14 }}>
            {breakdown.unrecorded} {breakdown.unrecorded === 1 ? "record has" : "records have"} no named contributor.
          </p>
        ) : null}
      </section>

      <section className="section" aria-labelledby="family-records-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Family records</p>
            <h3 className="h2" style={{ fontSize: 26 }} id="family-records-heading">Written about the family</h3>
          </div>
          <span className="section-note">{pluralize(familyRecords.length, "record")}</span>
        </div>
        {familyRecords.length === 0 ? (
          <div className="notice">
            <strong>No family records have been written yet.</strong>
            <p>A record in the family category will be gathered here.</p>
          </div>
        ) : (
          <div className="recent-memories">
            {familyRecords.map((record) => (
              <Link key={record.id} href={`/memories?record=${record.id}`} className="recent-memory">
                <span className="recent-memory-top">
                  <h3>{record.title}</h3>
                  <time>{record.date ? formatShortDate(record.date) : "Date not recorded"}</time>
                </span>
                {record.contributor ? <span className="journal-kind">By {record.contributor}</span> : null}
                {record.narrative ? <p>{record.narrative}</p> : null}
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="family-folder-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">07_FAMILY</p>
            <h3 className="h2" style={{ fontSize: 26 }} id="family-folder-heading">Kept in the family folder</h3>
          </div>
          <span className="section-note">{pluralize(familyFolder.entries.length, "file")}</span>
        </div>

        {familyFolder.status === "error" ? (
          <div className="notice error" role="alert">
            <strong>The family folder is temporarily unavailable.</strong>
            <p>{familyFolder.error ?? "Dropbox did not respond. This is not an empty folder."}</p>
          </div>
        ) : familyFolder.status === "missing" ? (
          <div className="notice warn">
            <strong>The family folder was not found.</strong>
            <p>{familyFolder.path} is not present in Dropbox. Nothing was created automatically.</p>
          </div>
        ) : familyFolder.entries.length === 0 ? (
          <div className="empty">
            <div className="glyph" aria-hidden="true">□</div>
            <h3>This folder is empty.</h3>
            <p>Nothing has been placed here yet. The folder itself remains untouched.</p>
          </div>
        ) : (
          <div>
            {familyFolder.entries.map((entry) => (
              <div className="file-row" key={entry.path}>
                <span>{entry.name}</span>
                <span>{[formatShortDate(entry.modified), formatBytes(entry.size)].filter(Boolean).join(" · ")}</span>
              </div>
            ))}
          </div>
        )}
        <p className="section-note" style={{ marginTop: 14 }}>
          <FamilyIcon size={13} /> Status: {FOLDER_STATUS_LABELS[familyFolder.status]} · originals remain in Dropbox.
        </p>
      </section>
    </section>
  );
}
