"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Folders } from "@/components/folders";
import { Gallery, type FolderSummary } from "@/components/gallery";
import { FeatherIcon, FolderIcon, GalleryIcon, TimelineIcon, UploadIcon } from "@/components/icons";
import { Lightbox } from "@/components/lightbox";
import { Memories } from "@/components/memories";
import { TimelineView } from "@/components/timeline";
import { Uploader } from "@/components/uploader";
import { useLinkBatcher } from "@/components/use-links";
import {
  countByKind,
  type MediaCounts,
  type MediaItem,
  type MemoryRecord,
  type Timeline,
} from "@/lib/shared";

type View = "gallery" | "timeline" | "memories" | "add" | "folders";

const EMPTY_COUNTS: MediaCounts = { all: 0, image: 0, video: 0, audio: 0, document: 0 };

async function readJson<T>(response: Response): Promise<T> {
  if (response.status === 401) {
    window.location.reload();
    throw new Error("Your family session has ended.");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "The archive did not respond.");
  return data;
}

export function Archive() {
  const [view, setView] = useState<View>("gallery");
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [counts, setCounts] = useState<MediaCounts>(EMPTY_COUNTS);
  const [folders, setFolders] = useState<FolderSummary[]>([]);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaError, setMediaError] = useState("");

  const [records, setRecords] = useState<MemoryRecord[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(true);
  const [memoriesError, setMemoriesError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(true);
  const [timelineError, setTimelineError] = useState("");

  const [lightboxPath, setLightboxPath] = useState<string | null>(null);

  const { links, request } = useLinkBatcher();

  const loadMedia = useCallback(async () => {
    setMediaLoading(true);
    setMediaError("");
    try {
      const data = await readJson<{ items: MediaItem[]; counts: MediaCounts; folders: FolderSummary[] }>(
        await fetch("/api/media", { cache: "no-store" }),
      );
      setMedia(data.items ?? []);
      setCounts(data.counts ?? countByKind(data.items ?? []));
      setFolders(data.folders ?? []);
    } catch (cause) {
      setMediaError(cause instanceof Error ? cause.message : "The gallery could not be opened.");
    } finally {
      setMediaLoading(false);
    }
  }, []);

  const loadMemories = useCallback(async () => {
    setMemoriesLoading(true);
    setMemoriesError("");
    try {
      const data = await readJson<{ records: MemoryRecord[]; warnings: string[] }>(
        await fetch("/api/memories", { cache: "no-store" }),
      );
      setRecords(data.records ?? []);
      setWarnings(data.warnings ?? []);
    } catch (cause) {
      setMemoriesError(cause instanceof Error ? cause.message : "Records could not be read.");
    } finally {
      setMemoriesLoading(false);
    }
  }, []);

  const loadTimeline = useCallback(async () => {
    setTimelineLoading(true);
    setTimelineError("");
    try {
      const data = await readJson<Timeline>(await fetch("/api/timeline", { cache: "no-store" }));
      setTimeline(data);
    } catch (cause) {
      setTimelineError(cause instanceof Error ? cause.message : "The timeline could not be built.");
    } finally {
      setTimelineLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMedia();
    void loadMemories();
    void loadTimeline();
  }, [loadMedia, loadMemories, loadTimeline]);

  const lightboxIndex = useMemo(
    () => (lightboxPath ? media.findIndex((item) => item.path === lightboxPath) : -1),
    [lightboxPath, media],
  );

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.reload();
  }

  const countsForHero = counts;
  const recordCount = records.length;

  return (
    <div className="shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setView("gallery")} aria-label="Arkana, the childhood archive">
          <span className="brand-mark" aria-hidden="true">A</span>
          <span className="brand-name">
            ARKANA
            <small>The Childhood Archive</small>
          </span>
        </button>
        <button className="quiet-button" type="button" onClick={logout}>
          Leave archive ↗
        </button>
      </header>

      <section className="hero">
        <p className="eyebrow">A life, beautifully kept</p>
        <h1>
          Her story, <em>as it unfolds.</em>
        </h1>
        <p className="hero-copy">
          Every photograph, every little voice, every moment worth keeping — held privately in the family Dropbox and
          gathered here as a quiet library.
        </p>
        <div className="hero-stats">
          <div className="stat">
            <strong>{countsForHero.image}</strong>
            <span>Photographs</span>
          </div>
          <div className="stat">
            <strong>{countsForHero.video}</strong>
            <span>Moving memories</span>
          </div>
          <div className="stat">
            <strong>{countsForHero.audio}</strong>
            <span>Sounds kept</span>
          </div>
          <div className="stat">
            <strong>{recordCount}</strong>
            <span>Written records</span>
          </div>
        </div>
      </section>

      <nav className="tabs" aria-label="Archive sections">
        <Tab active={view === "gallery"} onClick={() => setView("gallery")} label="Gallery">
          <GalleryIcon />
        </Tab>
        <Tab active={view === "timeline"} onClick={() => setView("timeline")} label="Timeline">
          <TimelineIcon />
        </Tab>
        <Tab active={view === "memories"} onClick={() => setView("memories")} label="Records">
          <FeatherIcon />
        </Tab>
        <Tab active={view === "add"} onClick={() => setView("add")} label="Add">
          <UploadIcon />
        </Tab>
        <Tab active={view === "folders"} onClick={() => setView("folders")} label="Archive">
          <FolderIcon />
        </Tab>
      </nav>

      {view === "gallery" ? (
        <Gallery
          items={media}
          counts={counts}
          folders={folders}
          loading={mediaLoading}
          error={mediaError}
          links={links}
          requestLink={request}
          onOpen={(path) => setLightboxPath(path)}
        />
      ) : null}

      {view === "timeline" ? (
        <TimelineView
          timeline={timeline}
          loading={timelineLoading}
          error={timelineError}
          links={links}
          requestLink={request}
          onOpenMedia={(path) => {
            setView("gallery");
            setLightboxPath(path);
          }}
        />
      ) : null}

      {view === "memories" ? (
        <Memories
          records={records}
          loading={memoriesLoading}
          error={memoriesError}
          warnings={warnings}
          mediaItems={media}
          links={links}
          requestLink={request}
          onRefresh={async () => {
            await Promise.all([loadMemories(), loadTimeline()]);
          }}
          onOpenMedia={(path) => {
            setView("gallery");
            setLightboxPath(path);
          }}
        />
      ) : null}

      {view === "add" ? (
        <Uploader
          onUploaded={() => {
            void loadMedia();
          }}
        />
      ) : null}

      {view === "folders" ? <Folders /> : null}

      <footer className="footer">
        Made with love. Preserved for a lifetime and beyond.
        <small>Originals remain in the family Dropbox · no AI interpretation in this release</small>
      </footer>

      {lightboxPath && lightboxIndex >= 0 ? (
        <Lightbox
          items={media}
          index={lightboxIndex}
          links={links}
          requestLink={request}
          onClose={() => setLightboxPath(null)}
          onIndexChange={(index) => setLightboxPath(media[index]?.path ?? null)}
        />
      ) : null}
    </div>
  );
}

function Tab({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      className="tab"
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
    >
      {children}
      {label}
    </button>
  );
}
