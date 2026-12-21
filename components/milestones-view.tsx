"use client";

import Link from "next/link";
import { useArchive } from "@/components/archive-context";
import { EvidenceThumb } from "@/components/media-card";
import { CATEGORY_LABELS, formatDate, sortRecordsByDate } from "@/lib/shared";

export function MilestonesView() {
  const { records, timeline, media, errors, openLightbox } = useArchive();
  const milestones = sortRecordsByDate(
    records.filter((record) => record.category === "milestone" || record.milestone !== null),
    "asc",
  );

  const ages = new Map<string, string | null>();
  for (const entry of timeline?.entries ?? []) ages.set(entry.id, entry.ageLabel);
  for (const entry of timeline?.undated ?? []) ages.set(entry.id, entry.ageLabel);

  return (
    <section className="section" aria-labelledby="milestones-heading">
      <div className="page-head">
        <div>
          <p className="eyebrow">Firsts and thresholds</p>
          <h2 className="h2" id="milestones-heading">Milestones</h2>
        </div>
        <span className="section-note">Only what the family documented</span>
      </div>

      {errors.memories ? (
        <div className="notice error" role="alert">
          <strong>Milestones could not be read.</strong>
          <p>{errors.memories}</p>
        </div>
      ) : null}

      {milestones.length === 0 ? (
        <div className="empty">
          <div className="glyph" aria-hidden="true">✦</div>
          <h3>No milestones have been written yet.</h3>
          <p>
            A milestone appears here only when the family records one. Nothing is inferred from a photograph or a
            date.
          </p>
          <Link href="/memories?new=milestone" className="button small">
            Record a milestone
          </Link>
        </div>
      ) : (
        <div className="milestone-grid">
          {milestones.map((record) => {
            const age = ages.get(record.id) ?? null;
            return (
              <article className="milestone-card" key={record.id}>
                <span className="milestone-stage">
                  {record.milestone?.stage || CATEGORY_LABELS[record.category]}
                </span>
                <h3>{record.title}</h3>
                <div className="meta-line">
                  <span>{record.date ? `${formatDate(record.date)}${record.dateApproximate ? " · approximate" : ""}` : "Date not recorded"}</span>
                  {age ? <span>{age} old</span> : null}
                  {record.contributor ? <span>By {record.contributor}</span> : null}
                </div>
                {record.milestone?.label ? <p className="section-note">{record.milestone.label}</p> : null}
                {record.narrative ? <p>{record.narrative}</p> : null}
                {record.mediaPaths.length > 0 ? (
                  <div className="evidence-row">
                    {record.mediaPaths.map((path) => (
                      <EvidenceThumb
                        key={path}
                        path={path}
                        onOpen={() => openLightbox(path, media)}
                      />
                    ))}
                  </div>
                ) : null}
                <div>
                  <Link href={`/memories?record=${record.id}`} className="text-link">
                    Read the full record
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
