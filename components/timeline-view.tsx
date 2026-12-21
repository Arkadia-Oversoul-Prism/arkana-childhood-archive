"use client";

import Link from "next/link";
import { useState } from "react";
import { useArchive } from "@/components/archive-context";
import { EvidenceThumb } from "@/components/media-card";
import { CATEGORY_LABELS, formatShortDate, pluralize, type TimelineEntry } from "@/lib/shared";

function TimelineCard({ entry, onOpen }: { entry: TimelineEntry; onOpen: (path: string) => void }) {
  const isMilestone = entry.category === "milestone" || entry.milestone !== null;
  return (
    <article className={`tl-entry${isMilestone ? " is-milestone" : ""}`}>
      <div className="tl-top">
        <h4>{entry.title}</h4>
        <span className="tl-date">{entry.dateLabel}</span>
      </div>
      <div className="tl-flags">
        <span className="flag">{CATEGORY_LABELS[entry.category]}</span>
        {entry.milestone ? <span className="flag milestone">{entry.milestone.stage || "Milestone"}</span> : null}
        {entry.ageLabel ? <span className="flag age">{entry.ageLabel} old</span> : null}
        {entry.dateApproximate ? <span className="flag approx">Approximate date</span> : null}
        {entry.dateUnknown ? <span className="flag approx">Date unknown</span> : null}
      </div>
      {entry.narrative ? <p className="tl-body">{entry.narrative}</p> : null}
      {entry.mediaPaths.length > 0 ? (
        <div className="evidence-row">
          {entry.mediaPaths.map((path) => (
            <EvidenceThumb key={path} path={path} onOpen={() => onOpen(path)} />
          ))}
        </div>
      ) : null}
      <div>
        <Link href={`/memories?record=${entry.id}`} className="text-link">
          Read in memories
        </Link>
      </div>
    </article>
  );
}

export function TimelineView() {
  const { timeline, media, errors, openLightbox, loading } = useArchive();
  const [mode, setMode] = useState<"month" | "day">("month");
  const open = (path: string) => openLightbox(path, media);

  return (
    <section className="section" aria-labelledby="timeline-heading" aria-busy={loading || undefined}>
      <div className="page-head">
        <div>
          <p className="eyebrow">Chronology</p>
          <h2 className="h2" id="timeline-heading">Growing up</h2>
        </div>
        <span className="section-note">Only documented dates</span>
      </div>

      {errors.timeline ? (
        <div className="notice error" role="alert">
          <strong>The timeline could not be built.</strong>
          <p>{errors.timeline}</p>
        </div>
      ) : null}

      <div className="timeline-tools">
        <p className="section-note" style={{ margin: 0, maxWidth: "52ch", lineHeight: 1.7 }}>
          {timeline?.birthDate
            ? `Ages are measured from Arkana's documented birth date, ${formatShortDate(timeline.birthDate)}.`
            : "No birth date is documented in this deployment, so ages are not shown. Set ARKANA_BIRTH_DATE to show them."}
        </p>
        <div className="segmented" role="group" aria-label="Timeline density">
          <button type="button" aria-pressed={mode === "month"} onClick={() => setMode("month")}>
            By month
          </button>
          <button type="button" aria-pressed={mode === "day"} onClick={() => setMode("day")}>
            By day
          </button>
        </div>
      </div>

      {!timeline && loading ? <p className="state">Ordering the days…</p> : null}

      {timeline && timeline.entries.length === 0 && timeline.undated.length === 0 ? (
        <div className="empty">
          <div className="glyph" aria-hidden="true">◷</div>
          <h3>No dated memories yet.</h3>
          <p>A record with a known date will appear here, in order, with its evidence beside it.</p>
        </div>
      ) : null}

      {timeline && timeline.approximateCount + timeline.unknownCount > 0 ? (
        <div className="notice">
          <strong>Honest about what is uncertain.</strong>
          <p>
            {timeline.approximateCount} {timeline.approximateCount === 1 ? "record has" : "records have"} an
            approximate date, and {timeline.unknownCount} {timeline.unknownCount === 1 ? "has" : "have"} no date at
            all. Those are marked rather than guessed.
          </p>
        </div>
      ) : null}

      {timeline && mode === "day" ? (
        <div className="timeline">
          {timeline.entries.map((entry) => (
            <div key={entry.id}>
              <p className="month-label">{entry.dateLabel}</p>
              <TimelineCard entry={entry} onOpen={open} />
            </div>
          ))}
        </div>
      ) : null}

      {timeline && mode === "month" ? (
        <div className="timeline">
          {timeline.years.map((year) => (
            <div className="timeline-year" key={year.key}>
              <h3 className="year-label">{year.label}</h3>
              {year.months.map((month) => (
                <div className="timeline-month" key={month.key}>
                  <p className="month-label">{month.label}</p>
                  {month.entries.map((entry) => (
                    <TimelineCard key={entry.id} entry={entry} onOpen={open} />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : null}

      {timeline && timeline.undated.length > 0 ? (
        <div className="undated-block">
          <div className="section-head">
            <div>
              <p className="eyebrow">Undated</p>
              <h2 className="h2" style={{ fontSize: 26 }}>Held without a date</h2>
            </div>
            <span className="section-note">{pluralize(timeline.undated.length, "record")}</span>
          </div>
          <div className="timeline" style={{ borderLeftColor: "transparent", paddingLeft: 0 }}>
            {timeline.undated.map((entry) => (
              <TimelineCard key={entry.id} entry={entry} onOpen={open} />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
