"use client";

import { useEffect, useMemo, useState } from "react";
import { useArchive } from "@/components/archive-context";
import { SearchIcon } from "@/components/icons";
import { MediaCard } from "@/components/media-card";
import {
  FOLDER_STATUS_LABELS,
  SORT_KEYS,
  SORT_LABELS,
  availableYears,
  filterAndSortMedia,
  mediaYear,
  type MediaKind,
  type SortKey,
} from "@/lib/shared";

const KIND_FILTERS: { key: MediaKind | "all"; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "image", label: "Photographs" },
  { key: "video", label: "Films" },
  { key: "audio", label: "Sounds" },
  { key: "document", label: "Papers" },
];

const FOLDER_FILTERS = [
  { key: "all", label: "All folders" },
  { key: "photographs", label: "02_PHOTOGRAPHS" },
  { key: "video", label: "03_VIDEO" },
  { key: "audio", label: "04_AUDIO" },
];

export function GalleryView() {
  const { media, counts, folders, links, requestLink, openLightbox, errors, loading } = useArchive();
  const [kind, setKind] = useState<MediaKind | "all">("all");
  const [folder, setFolder] = useState("all");
  const [year, setYear] = useState("all");
  const [rawQuery, setRawQuery] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("date_desc");

  useEffect(() => {
    const timer = setTimeout(() => setQuery(rawQuery), 180);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  const years = useMemo(() => availableYears(media), [media]);

  const visible = useMemo(() => {
    let list = filterAndSortMedia(media, { kind, query, sort });
    if (folder !== "all") list = list.filter((item) => item.folder === folder);
    if (year !== "all") list = list.filter((item) => mediaYear(item) === year);
    return list;
  }, [media, kind, query, sort, folder, year]);

  const unavailable = folders.filter((entry) => entry.status === "missing" || entry.status === "error");

  return (
    <section className="section" aria-labelledby="gallery-heading" aria-busy={loading || undefined}>
      <div className="page-head">
        <div>
          <p className="eyebrow">The collection</p>
          <h2 className="h2" id="gallery-heading">Memory gallery</h2>
        </div>
        <span className="section-note">Originals preserved in Dropbox</span>
      </div>

      {errors.media ? (
        <div className="notice error" role="alert">
          <strong>The gallery could not be opened.</strong>
          <p>{errors.media}</p>
        </div>
      ) : null}

      {unavailable.length > 0 ? (
        <div className="notice warn">
          <strong>Some archive folders are not available.</strong>
          <p>
            {unavailable
              .map((entry) => `${entry.name}: ${FOLDER_STATUS_LABELS[entry.status].toLowerCase()}${entry.error ? ` (${entry.error})` : ""}`)
              .join(" · ")}
            . Everything else in the archive still works.
          </p>
        </div>
      ) : null}

      <div className="gallery-toolbar">
        <div className="search-field">
          <SearchIcon />
          <input
            type="search"
            className="input"
            value={rawQuery}
            onChange={(event) => setRawQuery(event.target.value)}
            placeholder="Search by filename"
            aria-label="Search the collection by filename"
          />
        </div>

        <div className="toolbar-end">
          <span className="section-note">
            {visible.length} {visible.length === 1 ? "piece" : "pieces"}
            {query ? ` matching “${query}”` : ""}
          </span>
          <label className="inline-select">
            <span className="section-note">Order</span>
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

        <div className="chip-row" role="group" aria-label="Filter by kind">
          {KIND_FILTERS.map((filter) => (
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

        <div className="chip-row" role="group" aria-label="Filter by folder">
          {FOLDER_FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className="chip"
              aria-pressed={folder === filter.key}
              onClick={() => setFolder(filter.key)}
            >
              {filter.label}
            </button>
          ))}
          {years.length > 0 ? (
            <label className="inline-select" style={{ marginLeft: 4 }}>
              <span className="section-note">Year</span>
              <select
                className="select"
                value={year}
                onChange={(event) => setYear(event.target.value)}
                aria-label="Filter by year"
              >
                <option value="all">All years</option>
                {years.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="empty">
          <div className="glyph" aria-hidden="true">✳</div>
          <h3>{media.length === 0 ? "The archive is ready for its first memory." : "Nothing matches that search."}</h3>
          <p>
            {media.length === 0
              ? "Add a photograph, a film or a voice note, and it will live in Dropbox and appear here."
              : "Try a different word, or clear the filters to see everything again."}
          </p>
        </div>
      ) : (
        <div className="gallery-grid">
          {visible.map((item, index) => (
            <MediaCard
              key={item.id}
              item={item}
              ratio={index % 3 === 1 ? "square" : index % 3 === 2 ? "wide" : "tall"}
              onOpen={(path) => openLightbox(path, visible)}
              requestLink={requestLink}
              links={links}
            />
          ))}
        </div>
      )}

      <div className="folder-strip" aria-label="Archive folders">
        {folders.map((entry) => (
          <span
            key={entry.key}
            className={`folder-pill${entry.status === "missing" ? " is-missing" : entry.status === "error" ? " is-error" : ""}`}
          >
            {entry.name}
            <b>{entry.status === "ok" ? entry.count : FOLDER_STATUS_LABELS[entry.status]}</b>
          </span>
        ))}
      </div>
    </section>
  );
}
