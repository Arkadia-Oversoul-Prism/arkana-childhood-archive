"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "@/components/icons";
import { formatBytes, formatDate, type MediaItem } from "@/lib/shared";

type Props = {
  items: MediaItem[];
  index: number;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onClose: () => void;
  onIndexChange: (index: number) => void;
};

export function Lightbox({ items, index, links, requestLink, onClose, onIndexChange }: Props) {
  const item = items[index];
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const touchStart = useRef<number | null>(null);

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
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  if (!item) return null;

  const resolved = url ?? links[item.path] ?? null;

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${item.name}. ${item.kind}.`}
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
      <div className="lightbox-top">
        <div className="lightbox-title">
          <strong>{item.name}</strong>
          <span>
            {item.kind === "image" ? "Photograph" : item.kind === "video" ? "Moving memory" : item.kind === "audio" ? "Sound" : "Document"}
            {items.length > 1 ? ` · ${index + 1} of ${items.length}` : ""}
          </span>
        </div>
        <button className="lightbox-close" type="button" onClick={onClose} aria-label="Close viewer">
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="lightbox-stage">
        {index > 0 ? (
          <button className="lightbox-nav prev" type="button" onClick={() => onIndexChange(index - 1)} aria-label="Previous">
            <ChevronLeftIcon size={18} />
          </button>
        ) : null}

        {status === "loading" && !resolved ? <p className="state" style={{ color: "rgba(244,236,221,.6)" }}>Opening…</p> : null}

        {resolved && item.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={resolved} alt={item.name} onError={() => setStatus("error")} />
        ) : null}

        {resolved && item.kind === "video" ? (
          <video key={resolved} src={resolved} controls autoPlay playsInline preload="metadata" />
        ) : null}

        {resolved && item.kind === "audio" ? (
          <div className="lightbox-audio">
            <div className="glyph" aria-hidden="true">♪</div>
            <p style={{ fontFamily: "var(--serif)", fontSize: 18, margin: "10px 0 0" }}>{item.name}</p>
            <audio key={resolved} src={resolved} controls autoPlay />
          </div>
        ) : null}

        {resolved && item.kind === "document" ? (
          <div className="lightbox-audio">
            <div className="glyph" aria-hidden="true">✳</div>
            <p style={{ margin: "10px 0 18px" }}>This file is stored in Dropbox.</p>
            <a className="button ghost" href={resolved} target="_blank" rel="noreferrer noopener">
              Open {item.name}
            </a>
          </div>
        ) : null}

        {status === "error" ? (
          <p className="state" style={{ color: "rgba(244,236,221,.75)" }}>
            This file could not be opened. The original is still safe in Dropbox.
          </p>
        ) : null}

        {index < items.length - 1 ? (
          <button className="lightbox-nav next" type="button" onClick={() => onIndexChange(index + 1)} aria-label="Next">
            <ChevronRightIcon size={18} />
          </button>
        ) : null}
      </div>

      <div className="lightbox-foot">
        <span>
          {[formatDate(item.modified), formatBytes(item.size)].filter(Boolean).join(" · ") || "Stored in Dropbox"}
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
