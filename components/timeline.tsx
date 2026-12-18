"use client";

import { useEffect, useState } from "react";
import {
  CATEGORY_LABELS,
  formatShortDate,
  type Timeline,
  type TimelineEntry,
} from "@/lib/shared";

type Props = {
  timeline: Timeline | null;
  loading: boolean;
  error: string;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onOpenMedia: (path: string) => void;
};

export function TimelineView({ timeline, loading, error, links, requestLink, onOpenMedia }: Props) {
  const [mode, setMode] = useState<"month" | "day">("month");

  return (
    <section className="section" aria-labelledby="timeline-heading">
      <div className="section-head">
        <div>
          <p className="eyebrow">Chronology</p>
          <h2 id="timeline-heading">The timeline</h2>
        </div>
        <span className="section-note">Only documented dates</span>
      </div>

      {error ? (
        <div className="notice error" role="alert">
          <strong>The timeline could not be built.</strong>
          <p>{error}</p>
        </div>
      ) : null}

      <div className="timeline-tools">
        <p className="birth-note">
          {timeline?.birthDate
            ? `Ages are measured from Arkana's documented birth date, ${formatShortDate(timeline.birthDate)}.`
            : "No birth date is documented in this deployment, so ages are not shown. Add ARKANA_BIRTH_DATE to show them."}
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

      {loading ? <p className="state">Ordering the days…</p> : null}

      {!loading && timeline && timeline.entries.length === 0 && timeline.undated.length === 0 ? (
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
            {timeline.approximateCount} {timeline.approximateCount === 1 ? "record has" : "records have"} an approximate
            date, and {timeline.unknownCount} {timeline.unknownCount === 1 ? "has" : "have"} no date at all. Those are
            marked rather than guessed.
          </p>
        </div>
      ) : null}

      {timeline && mode === "day" ? (
        <div className="timeline">
          {timeline.entries.map((entry) => (
            <div key={entry.id}>
              <p className="month-label">{entry.dateLabel}</p>
              <TimelineCard
                entry={entry}
                links={links}
                requestLink={requestLink}
                onOpenMedia={onOpenMedia}
              />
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
                    <TimelineCard
                      key={entry.id}
                      entry={entry}
                      links={links}
                      requestLink={requestLink}
                      onOpenMedia={onOpenMedia}
                    />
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
              <h2 style={{ fontSize: 26 }}>Held without a date</h2>
            </div>
            <span className="section-note">{timeline.undated.length} records</span>
          </div>
          <div className="timeline" style={{ borderLeftColor: "transparent", paddingLeft: 0 }}>
            {timeline.undated.map((entry) => (
              <TimelineCard
                key={entry.id}
                entry={entry}
                links={links}
                requestLink={requestLink}
                onOpenMedia={onOpenMedia}
              />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function TimelineCard({
  entry,
  links,
  requestLink,
  onOpenMedia,
}: {
  entry: TimelineEntry;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onOpenMedia: (path: string) => void;
}) {
  return (
    <article className="entry">
      <div className="entry-top">
        <h4>{entry.title}</h4>
        <span className="entry-date">{entry.dateLabel}</span>
      </div>
      <div className="entry-flags">
        <span className="flag">{CATEGORY_LABELS[entry.category]}</span>
        {entry.ageLabel ? <span className="flag age">{entry.ageLabel} old</span> : null}
        {entry.dateApproximate ? <span className="flag approx">Approximate date</span> : null}
        {entry.dateUnknown ? <span className="flag approx">Date unknown</span> : null}
      </div>
      {entry.narrative ? <p className="entry-body">{entry.narrative}</p> : null}
      {entry.mediaPaths.length > 0 ? (
        <div className="evidence">
          {entry.mediaPaths.map((path) => (
            <EvidenceButton
              key={path}
              path={path}
              links={links}
              requestLink={requestLink}
              onOpen={() => onOpenMedia(path)}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function EvidenceButton({
  path,
  links,
  requestLink,
  onOpen,
}: {
  path: string;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onOpen: () => void;
}) {
  const name = path.split("/").pop() ?? path;
  const url = links[path] ?? null;
  const visual = /\.(jpe?g|png|gif|webp|heic|heif|avif|tiff?|bmp|mp4|mov|m4v|webm)$/i.test(name);

  useEffect(() => {
    if (visual) void requestLink(path);
  }, [visual, path, requestLink]);

  return (
    <button type="button" onClick={onOpen} title={path}>
      {visual && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" />
      ) : null}
      <span>{name}</span>
    </button>
  );
}
