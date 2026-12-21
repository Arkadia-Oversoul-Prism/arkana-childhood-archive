"use client";

import { useEffect, useRef, useState } from "react";
import { PlayIcon } from "@/components/icons";
import {
  formatBytes,
  formatShortDate,
  mediaDate,
  mediaKindFromName,
  thumbnailSrc,
  type MediaItem,
  type ThumbnailSize,
} from "@/lib/shared";

const FOLDER_LABELS: Record<string, string> = {
  photographs: "Photographs",
  video: "Video",
  audio: "Sound",
};

export const VIDEO_POSTER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 10"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e7d8c0"/><stop offset="0.55" stop-color="#c9a877"/><stop offset="1" stop-color="#8f7448"/></linearGradient></defs><rect width="16" height="10" fill="url(#g)"/><g fill="#fff" opacity="0.2"><circle cx="3.6" cy="2.8" r="1.5"/><circle cx="12.2" cy="7.4" r="2.1"/></g></svg>',
)}`;

export function MediaThumb({
  path,
  alt,
  size = "w480h320",
  fallback = "✦",
}: {
  path: string;
  alt: string;
  size?: ThumbnailSize;
  fallback?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [path]);

  if (failed) {
    return (
      <span className="thumb-glyph" aria-hidden="true">
        {fallback}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={thumbnailSrc(path, size)}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

type Ratio = "tall" | "square" | "wide";

export function MediaCard({
  item,
  ratio = "tall",
  onOpen,
  requestLink,
  links,
  showFolder = false,
}: {
  item: MediaItem;
  ratio?: Ratio;
  onOpen: (path: string) => void;
  requestLink: (path: string) => Promise<string | null>;
  links: Record<string, string | null>;
  showFolder?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false);
  const url = links[item.path] ?? null;
  const date = mediaDate(item);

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
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (seen && item.kind === "video" && !url) void requestLink(item.path);
  }, [seen, item.kind, item.path, url, requestLink]);

  const frameClass = `media-frame ${item.kind === "video" ? "is-video" : `ratio-${ratio}`}`;
  const badge =
    item.kind === "video" ? "Film" : item.kind === "audio" ? "Sound" : item.kind === "document" ? "Paper" : null;

  return (
    <button className="media-card" type="button" onClick={() => onOpen(item.path)} ref={ref} aria-label={`Open ${item.name}`}>
      <span className={frameClass}>
        {item.kind === "image" ? <MediaThumb path={item.path} alt={item.name} /> : null}

        {item.kind === "video" ? (
          url ? (
            <video
              src={url}
              poster={VIDEO_POSTER}
              muted
              playsInline
              preload="metadata"
              tabIndex={-1}
              aria-hidden="true"
            />
          ) : (
            <span className="thumb-glyph" aria-hidden="true">▷</span>
          )
        ) : null}

        {item.kind === "audio" ? (
          <span className="thumb-glyph" aria-hidden="true">♪</span>
        ) : null}

        {item.kind === "document" ? (
          <span className="thumb-glyph" aria-hidden="true">❧</span>
        ) : null}

        {item.kind === "video" || item.kind === "audio" ? (
          <span className="play-dot" aria-hidden="true">
            <span>
              <PlayIcon size={16} />
            </span>
          </span>
        ) : null}

        {badge ? <span className={item.kind === "audio" ? "media-badge sound" : "media-badge"}>{badge}</span> : null}
      </span>
      <span className="media-meta">
        <strong title={item.name}>{item.name}</strong>
        <small>{date ? formatShortDate(date) : formatBytes(item.size)}</small>
      </span>
      {showFolder && item.folder ? <span className="section-note">{FOLDER_LABELS[item.folder] ?? item.folder}</span> : null}
    </button>
  );
}

export function EvidenceThumb({ path, onOpen }: { path: string; onOpen: () => void }) {
  const name = path.split("/").pop() ?? path;
  const kind = mediaKindFromName(name);
  return (
    <button type="button" className="evidence-thumb" onClick={onOpen} title={path}>
      {kind === "image" ? (
        <MediaThumb path={path} alt="" size="w256h256" fallback="✦" />
      ) : (
        <span className="thumb-glyph" aria-hidden="true">
          {kind === "video" ? "▷" : kind === "audio" ? "♪" : "❧"}
        </span>
      )}
      <span>{name}</span>
    </button>
  );
}
