"use client";

import Link from "next/link";
import { useArchive } from "@/components/archive-context";
import {
  ArchiveIcon,
  ArrowRightIcon,
  FamilyIcon,
  FeatherIcon,
  FilmIcon,
  GalleryIcon,
  LetterIcon,
  MilestoneIcon,
  TimelineIcon,
} from "@/components/icons";
import { MediaCard, MediaThumb } from "@/components/media-card";
import {
  CATEGORY_LABELS,
  formatShortDate,
  mediaDate,
  pluralize,
  sortMediaByDate,
  sortRecordsByDate,
  type MemoryRecord,
} from "@/lib/shared";

function recordDateLine(record: MemoryRecord): string {
  if (!record.date) return "Date not recorded";
  return `${formatShortDate(record.date)}${record.dateApproximate ? " · approximate" : ""}`;
}

export function HomeView() {
  const { media, counts, records, links, requestLink, openLightbox, errors } = useArchive();

  const images = sortMediaByDate(media.filter((item) => item.kind === "image"));
  const hero = images[0] ?? null;
  const heroDate = hero ? mediaDate(hero) : null;
  const recentMedia = sortMediaByDate(media).slice(0, 6);
  const recentRecords = sortRecordsByDate(records).slice(0, 4);
  const milestoneRecords = records.filter((record) => record.category === "milestone" || record.milestone !== null);
  const milestones = sortRecordsByDate(milestoneRecords).slice(0, 3);
  const dated = sortRecordsByDate(records.filter((record) => record.date), "asc");
  const firstDated = dated[0] ?? null;
  const lastDated = dated[dated.length - 1] ?? null;

  const quick = [
    {
      href: "/gallery",
      label: "Memory gallery",
      description: `${pluralize(counts.image, "photograph")} · ${pluralize(counts.video, "film")}`,
      Icon: GalleryIcon,
    },
    {
      href: "/films",
      label: "Films & Sounds",
      description: `${pluralize(counts.video + counts.audio, "recording")}`,
      Icon: FilmIcon,
    },
    {
      href: "/timeline",
      label: "Timeline",
      description:
        firstDated && lastDated
          ? `${formatShortDate(firstDated.date)} → ${formatShortDate(lastDated.date)}`
          : "A chronological account",
      Icon: TimelineIcon,
    },
    {
      href: "/memories",
      label: "Memories",
      description: pluralize(records.length, "written record"),
      Icon: FeatherIcon,
    },
    {
      href: "/milestones",
      label: "Milestones",
      description: pluralize(milestoneRecords.length, "documented milestone"),
      Icon: MilestoneIcon,
    },
    { href: "/family", label: "Family", description: "Who contributed what", Icon: FamilyIcon },
    { href: "/letters", label: "Letters", description: "Kept for her future self", Icon: LetterIcon },
    { href: "/archive", label: "Archive", description: "The nine folders, honestly reported", Icon: ArchiveIcon },
  ];

  return (
    <>
      {errors.media || errors.memories ? (
        <div className="notice error" role="alert">
          <strong>Part of the archive could not be read.</strong>
          <p>{[errors.media, errors.memories].filter(Boolean).join(" · ")}</p>
        </div>
      ) : null}

      <section className="hero" aria-labelledby="home-heading">
        <div className="hero-copy">
          <p className="hero-name">Arkana</p>
          <p className="eyebrow">A life, beautifully kept</p>
          <h1 className="display" id="home-heading">
            Her story, <em>as it unfolds.</em>
          </h1>
          <p className="lede">
            Every photograph, every little voice, every moment worth keeping — held privately in the family
            Dropbox and gathered here as a quiet reading room.
          </p>
          <div className="hero-stats" aria-label="What the archive holds">
            <div className="stat">
              <strong>{counts.image}</strong>
              <span>Photographs</span>
            </div>
            <div className="stat">
              <strong>{counts.video}</strong>
              <span>Films</span>
            </div>
            <div className="stat">
              <strong>{counts.audio}</strong>
              <span>Sounds</span>
            </div>
            <div className="stat">
              <strong>{records.length}</strong>
              <span>Written records</span>
            </div>
          </div>
          <div className="hero-actions">
            <Link href="/gallery" className="button">
              Enter the gallery
              <ArrowRightIcon size={15} />
            </Link>
            <Link href="/timeline" className="button ghost">
              Follow her story
            </Link>
            <Link href="/memories?new=1" className="button ghost">
              Write a memory
            </Link>
          </div>
        </div>

        <figure className="hero-figure">
          {hero ? (
            <>
              <button
                type="button"
                className="hero-open"
                onClick={() => openLightbox(hero.path, images)}
                aria-label={`Open ${hero.name}`}
              >
                <MediaThumb path={hero.path} alt={hero.name} size="w1024h768" fallback="✦" />
              </button>
              <figcaption>
                {hero.name}
                {heroDate ? ` · ${formatShortDate(heroDate)}` : ""}
              </figcaption>
            </>
          ) : (
            <div className="hero-placeholder">
              The first photograph will appear here as soon as it is placed in the family archive.
            </div>
          )}
        </figure>
      </section>

      <section className="section" aria-labelledby="quick-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Wander through</p>
            <h2 className="h2" id="quick-heading">The collection</h2>
          </div>
        </div>
        <div className="quick-grid">
          {quick.map(({ href, label, description, Icon }) => (
            <Link key={href} href={href} className="quick-card">
              <Icon size={20} />
              <b>{label}</b>
              <small>{description}</small>
            </Link>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="recent-memories-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Recently written</p>
            <h2 className="h2" id="recent-memories-heading">Memories &amp; stories</h2>
          </div>
          <Link href="/memories" className="text-link">
            All memories
          </Link>
        </div>

        {recentRecords.length === 0 ? (
          <div className="empty">
            <div className="glyph" aria-hidden="true">✎</div>
            <h3>The first page is still blank.</h3>
            <p>Write what happened, in your own words. Dates are only added when they are known.</p>
            <Link href="/memories?new=1" className="button small">
              Write the first memory
            </Link>
          </div>
        ) : (
          <div className="recent-memories">
            {recentRecords.map((record) => (
              <Link key={record.id} href={`/memories?record=${record.id}`} className="recent-memory">
                <span className="recent-memory-top">
                  <h3>{record.title}</h3>
                  <time>{recordDateLine(record)}</time>
                </span>
                <span className="journal-kind">{CATEGORY_LABELS[record.category]}</span>
                {record.narrative ? <p>{record.narrative}</p> : null}
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="recent-media-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Recently added</p>
            <h2 className="h2" id="recent-media-heading">Photographs &amp; films</h2>
          </div>
          <Link href="/gallery" className="text-link">
            The full gallery
          </Link>
        </div>

        {recentMedia.length === 0 ? (
          <div className="empty">
            <div className="glyph" aria-hidden="true">✦</div>
            <h3>The archive is ready for its first photograph.</h3>
            <p>Add a photograph, a film or a voice note and it will live in Dropbox and appear here.</p>
            <Link href="/upload" className="button small">
              Add to the archive
            </Link>
          </div>
        ) : (
          <div className="gallery-grid home-gallery">
            {recentMedia.map((item, index) => (
              <MediaCard
                key={item.id}
                item={item}
                ratio={index % 3 === 1 ? "square" : index % 3 === 2 ? "wide" : "tall"}
                onOpen={(path) => openLightbox(path, recentMedia)}
                requestLink={requestLink}
                links={links}
              />
            ))}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="milestones-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Firsts and thresholds</p>
            <h2 className="h2" id="milestones-heading">Milestones</h2>
          </div>
          <Link href="/milestones" className="text-link">
            All milestones
          </Link>
        </div>

        {milestones.length === 0 ? (
          <div className="notice">
            <strong>No milestones have been written yet.</strong>
            <p>A milestone appears here only when the family records one, with the date they know.</p>
          </div>
        ) : (
          <div className="milestone-grid">
            {milestones.map((record) => (
              <Link key={record.id} href={`/memories?record=${record.id}`} className="milestone-card">
                <span className="milestone-stage">{record.milestone?.stage || CATEGORY_LABELS[record.category]}</span>
                <h3>{record.title}</h3>
                <div className="meta-line">
                  <span>{recordDateLine(record)}</span>
                  {record.contributor ? <span>By {record.contributor}</span> : null}
                </div>
                {record.narrative ? <p>{record.narrative}</p> : null}
              </Link>
            ))}
          </div>
        )}
      </section>

      {firstDated && lastDated ? (
        <section className="section" aria-labelledby="story-heading">
          <div className="section-head">
            <div>
              <p className="eyebrow">The story so far</p>
              <h2 className="h2" id="story-heading">A chronology, only where it is known</h2>
            </div>
            <Link href="/timeline" className="text-link">
              Open the timeline
            </Link>
          </div>
          <div className="recent-memory">
            <p className="lede" style={{ margin: 0 }}>
              The earliest documented entry is <strong>{formatShortDate(firstDated.date)}</strong>, and the most
              recent is <strong>{formatShortDate(lastDated.date)}</strong>. Approximate and unknown dates are
              labelled rather than smoothed over.
            </p>
          </div>
        </section>
      ) : null}
    </>
  );
}
