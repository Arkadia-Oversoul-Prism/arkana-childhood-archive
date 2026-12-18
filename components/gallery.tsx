"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PlayIcon, SearchIcon } from "@/components/icons";
import {
  SORT_LABELS,
  SORT_KEYS,
  filterAndSortMedia,
  formatBytes,
  formatShortDate,
  type MediaCounts,
  type MediaItem,
  type MediaKind,
  type SortKey,
} from "@/lib/shared";

export type FolderSummary = { key: string; name: string; path: string; count: number; error: string | null };

type Props = {
  items: MediaItem[];
  counts: MediaCounts;
  folders: FolderSummary[];
  loading: boolean;
  error: string;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onOpen: (path: string) => void;
};

const FILTERS: { key: MediaKind | "all"; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "image", label: "Photographs" },
  { key: "video", label: "Moving" },
  { key: "audio", label: "Sound" },
  { key: "document", label: "Papers" },
];

export function Gallery({ items, counts, folders, loading, error, links, requestLink, onOpen }: Props) {
  const [kind, setKind] = useState<MediaKind | "all">("all");
  const [rawQuery, setRawQuery] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("date_desc");

  useEffect(() => {
    const timer = setTimeout(() => setQuery(rawQuery), 180);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  const visible = useMemo(() => filterAndSortMedia(items, { kind, query, sort }), [items, kind, query, sort]);
  const visual = visible.filter((item) => item.kind !== "audio");
  const audio = visible.filter((item) => item.kind === "audio");
  const showAudioList = audio.length > 0;

  const missingFolders = folders.filter((folder) => folder.error);

  return (
    <section className="section" aria-labelledby="gallery-heading">
      <div className="section-head">
        <div>
          <p className="eyebrow">The collection</p>
          <h2 id="gallery-heading">Memory gallery</h2>
        </div>
        <span className="section-note">Originals preserved in Dropbox</span>
      </div>

      {error ? (
        <div className="notice error" role="alert">
          <strong>The gallery could not be opened.</strong>
          <p>{error}</p>
        </div>
      ) : null}

      {missingFolders.length > 0 ? (
        <div className="notice">
          <strong>Some archive folders are not available yet.</strong>
          <p>
            {missingFolders.map((folder) => `${folder.name} (${folder.error})`).join(" · ")}. Everything else in the
            archive still works.
          </p>
        </div>
      ) : null}

      <div className="toolbar">
        <div className="search">
          <SearchIcon />
          <input
            type="search"
            value={rawQuery}
            onChange={(event) => setRawQuery(event.target.value)}
            placeholder="Search by filename"
            aria-label="Search the collection by filename"
          />
        </div>
        <div className="filter-row" role="group" aria-label="Filter the collection">
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className="chip"
              aria-pressed={kind === filter.key}
              onClick={() => setKind(filter.key)}
            >
              {filter.label}
              <span className="chip-count">{counts[filter.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-end">
          <span className="section-note">
            {visible.length} {visible.length === 1 ? "piece" : "pieces"}
            {query ? ` matching “${query}”` : ""}
          </span>
          <label className="section-note" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            Order
            <select
              className="select"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              aria-label="Sort the collection"
            >
              {SORT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {SORT_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="grid" aria-hidden="true">
          {Array.from({ length: 10 }).map((_, index) => (
            <div className="card" key={index}>
              <div className="card-frame is-image is-loading" />
            </div>
          ))}
        </div>
      ) : null}

      {!loading && visible.length === 0 ? (
        <div className="empty">
          <div className="glyph" aria-hidden="true">✳</div>
          <h3>{items.length === 0 ? "The archive is ready for its first memory." : "Nothing matches that search."}</h3>
          <p>
            {items.length === 0
              ? "Add a photograph, a film or a voice note, and it will live in Dropbox and appear here."
              : "Try a different word, or clear the filters to see everything again."}
          </p>
        </div>
      ) : null}

      {visual.length > 0 ? (
        <div className="grid">
          {visual.map((item) => (
            <MediaCard key={item.id} item={item} links={links} requestLink={requestLink} onOpen={onOpen} />
          ))}
        </div>
      ) : null}

      {showAudioList ? (
        <div style={{ marginTop: visual.length > 0 ? 44 : 0 }}>
          <div className="section-head">
            <div>
              <p className="eyebrow">Sound</p>
              <h2 style={{ fontSize: 26 }}>Voice notes &amp; sounds</h2>
            </div>
            <span className="section-note">{audio.length} recordings</span>
          </div>
          <AudioList items={audio} links={links} requestLink={requestLink} />
        </div>
      ) : null}

      <div className="folder-strip" aria-label="Archive folders">
        {folders.map((folder) => (
          <span key={folder.key} className={folder.error ? "folder-pill is-missing" : "folder-pill"}>
            {folder.name} <b>{folder.error ? "unavailable" : folder.count}</b>
          </span>
        ))}
      </div>
    </section>
  );
}

function MediaCard({
  item,
  links,
  requestLink,
  onOpen,
}: {
  item: MediaItem;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onOpen: (path: string) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false);
  const url = links[item.path] ?? null;

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { rootMargin: "500px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (seen && (item.kind === "image" || item.kind === "video")) void requestLink(item.path);
  }, [seen, item.kind, item.path, requestLink]);

  const frameClass = `card-frame ${item.kind === "video" ? "is-video" : "is-image"}${seen && !url ? " is-loading" : ""}`;

  return (
    <button className="card" type="button" onClick={() => onOpen(item.path)} ref={ref} aria-label={`Open ${item.name}`}>
      <div className={frameClass}>
        {item.kind === "image" && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={item.name} loading="lazy" decoding="async" />
        ) : null}

        {item.kind === "video" && url ? (
          <video src={url} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" />
        ) : null}

        {item.kind !== "image" && item.kind !== "video" ? (
          <div className="placeholder-glyph" aria-hidden="true">
            {item.kind === "audio" ? "♪" : "✳"}
          </div>
        ) : null}

        {item.kind === "video" || item.kind === "audio" ? (
          <div className="play-badge" aria-hidden="true">
            <span>
              <PlayIcon size={16} />
            </span>
          </div>
        ) : null}

        {item.kind !== "image" ? (
          <span className="badge">
            {item.kind === "video" ? "Moving" : item.kind === "audio" ? "Sound" : "Paper"}
          </span>
        ) : null}
      </div>
      <span className="card-meta">
        <strong title={item.name}>{item.name}</strong>
        <small>{formatShortDate(item.modified) || formatBytes(item.size)}</small>
      </span>
    </button>
  );
}

function AudioList({
  items,
  links,
  requestLink,
}: {
  items: MediaItem[];
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
}) {
  const [playing, setPlaying] = useState<string | null>(null);

  async function play(item: MediaItem) {
    if (!links[item.path]) await requestLink(item.path);
    setPlaying(item.path);
  }

  return (
    <div className="audio-list">
      {items.map((item, index) => (
        <div key={item.id}>
          <button className="audio-row" type="button" onClick={() => play(item)}>
            <span className="audio-index">{String(index + 1).padStart(2, "0")}</span>
            <span>
              <span className="audio-title">{item.name}</span>
              <span className="audio-sub">
                {[formatShortDate(item.modified), formatBytes(item.size)].filter(Boolean).join(" · ") || "Stored in Dropbox"}
              </span>
            </span>
            <span className="audio-sub" aria-hidden="true">
              {playing === item.path ? "Playing" : "Listen"}
            </span>
          </button>
          {playing === item.path && links[item.path] ? (
            <audio src={links[item.path] as string} controls autoPlay onEnded={() => setPlaying(null)} style={{ width: "100%", marginBottom: 14 }} />
          ) : null}
        </div>
      ))}
    </div>
  );
}
