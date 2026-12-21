"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, ExternalIcon } from "@/components/icons";
import { VIDEO_POSTER } from "@/components/media-card";
import { formatBytes, formatDate, mediaDate, type MediaItem } from "@/lib/shared";

type Props = {
  items: MediaItem[];
  index: number;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onClose: () => void;
  onIndexChange: (index: number) => void;
};

function kindLabel(kind: MediaItem["kind"]): string {
  if (kind === "image") return "Photograph";
  if (kind === "video") return "Moving memory";
  if (kind === "audio") return "Sound";
  return "Document";
}

export function Lightbox({ items, index, links, requestLink, onClose, onIndexChange }: Props) {
  const item = items[index];
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const touchStart = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const url = item ? links[item.path] ?? null : null;

  useEffect(() => {
    if (!item) return;
    let active = true;
    setStatus("loading");
    requestLink(item.path).then((value) => {
      if (!active) return;
      setStatus(value ? "ready" : "error");
    });
    return () => {
      active = false;
    };
  }, [item, requestLink]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft" && index > 0) onIndexChange(index - 1);
      if (event.key === "ArrowRight" && index < items.length - 1) onIndexChange(index + 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, items.length, onClose, onIndexChange]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  if (!item) return null;

  const resolved = url ?? links[item.path] ?? null;
  const dated = mediaDate(item);

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${item.name}. ${kindLabel(item.kind)}.`}
      onTouchStart={(event) => {
        touchStart.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (start === null) return;
        const delta = (event.changedTouches[0]?.clientX ?? start) - start;
        if (Math.abs(delta) < 60) return;
        if (delta > 0 && index > 0) onIndexChange(index - 1);
        if (delta < 0 && index < items.length - 1) onIndexChange(index + 1);
      }}
    >
      <div className="lb-top">
        <div className="lb-title">
          <strong>{item.name}</strong>
          <span>
            {kindLabel(item.kind)}
            {items.length > 1 ? ` · ${index + 1} of ${items.length}` : ""}
          </span>
        </div>
        <button ref={closeRef} className="lb-close" type="button" onClick={onClose} aria-label="Close viewer">
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="lb-stage">
        {index > 0 ? (
          <button className="lb-nav prev" type="button" onClick={() => onIndexChange(index - 1)} aria-label="Previous">
            <ChevronLeftIcon size={20} />
          </button>
        ) : null}

        {status === "error" ? (
          <div className="lb-error">
            <div className="glyph" aria-hidden="true">❧</div>
            <p className="lb-message">
              This file could not be opened here. The original is still safe in Dropbox.
            </p>
            {resolved ? (
              <a className="button ghost" href={resolved} target="_blank" rel="noreferrer noopener">
                <ExternalIcon size={15} />
                Open the original
              </a>
            ) : null}
          </div>
        ) : (
          <>
            {status === "loading" && !resolved ? (
              <p className="lb-message">Opening from the family Dropbox…</p>
            ) : null}

            {resolved && item.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolved}
                alt={item.name}
                onLoad={() => setStatus("ready")}
                onError={() => setStatus("error")}
              />
            ) : null}

            {resolved && item.kind === "video" ? (
              <video
                key={resolved}
                src={resolved}
                poster={VIDEO_POSTER}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onError={() => setStatus("error")}
              />
            ) : null}

            {resolved && item.kind === "audio" ? (
              <div className="lb-audio">
                <div className="glyph" aria-hidden="true">♪</div>
                <p className="serif" style={{ fontSize: 18, margin: 0 }}>{item.name}</p>
                <audio key={resolved} src={resolved} controls autoPlay onError={() => setStatus("error")} />
              </div>
            ) : null}

            {resolved && item.kind === "document" ? (
              <div className="lb-audio">
                <div className="glyph" aria-hidden="true">❧</div>
                <p className="lb-message">This document is kept safely in Dropbox. Open the original to read it.</p>
                <a className="button ghost" href={resolved} target="_blank" rel="noreferrer noopener">
                  <ExternalIcon size={15} />
                  Open {item.name}
                </a>
              </div>
            ) : null}
          </>
        )}

        {index < items.length - 1 ? (
          <button className="lb-nav next" type="button" onClick={() => onIndexChange(index + 1)} aria-label="Next">
            <ChevronRightIcon size={20} />
          </button>
        ) : null}
      </div>

      <div className="lb-foot">
        <span>
          {[dated ? formatDate(dated) : "", formatBytes(item.size), item.folder ?? ""]
            .filter(Boolean)
            .join(" · ") || "Stored in Dropbox"}
        </span>
        {resolved ? (
          <a href={resolved} target="_blank" rel="noreferrer noopener">
            Open original ↗
          </a>
        ) : null}
      </div>
    </div>
  );
}
