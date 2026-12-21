"use client";

import { useState } from "react";
import { useArchive } from "@/components/archive-context";
import { ExternalIcon, FilmIcon } from "@/components/icons";
import { MediaCard } from "@/components/media-card";
import { formatBytes, formatShortDate, mediaDate, sortMediaByDate, type MediaItem } from "@/lib/shared";

export function FilmsView() {
  const { media, links, requestLink, openLightbox, errors } = useArchive();
  const videos = sortMediaByDate(media.filter((item) => item.kind === "video"));
  const audio = sortMediaByDate(media.filter((item) => item.kind === "audio"));
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  async function play(item: MediaItem) {
    setFailed(null);
    if (!links[item.path]) await requestLink(item.path);
    setPlaying(item.path);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Moving memories</p>
          <h2 className="h2" id="films-heading">Films &amp; Sounds</h2>
        </div>
        <span className="section-note">Played from temporary Dropbox links</span>
      </div>

      {errors.media ? (
        <div className="notice error" role="alert">
          <strong>The media folders could not be read.</strong>
          <p>{errors.media}</p>
        </div>
      ) : null}

      <section className="section" aria-labelledby="films-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">On film</p>
            <h3 className="h2" style={{ fontSize: 26 }}>Films</h3>
          </div>
          <span className="section-note">{videos.length} {videos.length === 1 ? "film" : "films"}</span>
        </div>

        {videos.length === 0 ? (
          <div className="empty">
            <div className="glyph" aria-hidden="true">▷</div>
            <h3>No films yet.</h3>
            <p>A video placed in the archive will appear here, wherever its folder.</p>
          </div>
        ) : (
          <>
            <div className="gallery-grid films-grid">
              {videos.map((item, index) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  ratio={index % 3 === 1 ? "square" : index % 3 === 2 ? "wide" : "tall"}
                  onOpen={(path) => openLightbox(path, videos)}
                  requestLink={requestLink}
                  links={links}
                  showFolder
                />
              ))}
            </div>
            <p className="section-note" style={{ marginTop: 18 }}>
              Films are shown wherever they live in the archive, including any kept in the photographs folder.
              Playback depends on the browser&apos;s codecs; the original file is always available.
            </p>
          </>
        )}
      </section>

      <section className="section" aria-labelledby="sounds-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">Voice notes &amp; sounds</p>
            <h3 className="h2" style={{ fontSize: 26 }} id="sounds-heading">Sounds</h3>
          </div>
          <span className="section-note">{audio.length} {audio.length === 1 ? "recording" : "recordings"}</span>
        </div>

        {audio.length === 0 ? (
          <div className="empty">
            <div className="glyph" aria-hidden="true">♪</div>
            <h3>No sounds yet.</h3>
            <p>A voice note or recording placed in the archive will be kept here, playable and private.</p>
          </div>
        ) : (
          <div className="audio-list">
            {audio.map((item, index) => {
              const date = mediaDate(item);
              const url = links[item.path] ?? null;
              const isPlaying = playing === item.path;
              const hasFailed = failed === item.path;
              return (
                <div key={item.id}>
                  <button className="audio-row" type="button" onClick={() => play(item)}>
                    <span className="audio-index">{String(index + 1).padStart(2, "0")}</span>
                    <span>
                      <span className="audio-title">{item.name}</span>
                      <span className="audio-sub">
                        {[date ? formatShortDate(date) : "", formatBytes(item.size), item.folder ?? ""]
                          .filter(Boolean)
                          .join(" · ") || "Stored in Dropbox"}
                      </span>
                    </span>
                    <span className="audio-sub" aria-hidden="true">{isPlaying ? "Playing" : "Listen"}</span>
                  </button>
                  {isPlaying ? (
                    <div className="audio-player">
                      {url && !hasFailed ? (
                        <audio
                          key={url}
                          src={url}
                          controls
                          autoPlay
                          onEnded={() => setPlaying(null)}
                          onError={() => setFailed(item.path)}
                        />
                      ) : (
                        <p className="form-notice">
                          {hasFailed
                            ? "This recording could not be played in this browser. The original is still safe in Dropbox."
                            : "Opening this recording…"}
                        </p>
                      )}
                      {url ? (
                        <a className="text-link" href={url} target="_blank" rel="noreferrer noopener" style={{ display: "inline-flex", gap: 6, marginTop: 8 }}>
                          <ExternalIcon size={13} />
                          Open original
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {videos.length + audio.length === 0 ? (
        <div className="notice">
          <strong>Nothing has been filmed or recorded yet.</strong>
          <p>Films and sounds are read from 03_VIDEO and 04_AUDIO, and any video kept in 02_PHOTOGRAPHS.</p>
          <FilmIcon size={18} />
        </div>
      ) : null}
    </>
  );
}
