"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArchiveProvider,
  type ArchiveContextValue,
  type ArchiveData,
} from "@/components/archive-context";
import {
  ArchiveIcon,
  ExternalIcon,
  FamilyIcon,
  FeatherIcon,
  FilmIcon,
  GalleryIcon,
  HomeIcon,
  LetterIcon,
  MenuIcon,
  MilestoneIcon,
  MoreIcon,
  TimelineIcon,
  UploadIcon,
} from "@/components/icons";
import { Lightbox } from "@/components/lightbox";
import { useLinkBatcher } from "@/components/use-links";
import {
  countByKind,
  type ArchiveFolderSummary,
  type MediaCounts,
  type MediaItem,
  type MemoryRecord,
  type Timeline,
} from "@/lib/shared";

export type ArchiveShellInitial = ArchiveData;

type NavItem = {
  href: string;
  label: string;
  icon: (props: { size?: number }) => React.ReactElement;
  count?: number;
  short?: string;
};

async function readJson<T>(response: Response): Promise<T> {
  if (response.status === 401) {
    window.location.reload();
    throw new Error("Your family session has ended.");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "The archive did not respond.");
  return data;
}

function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

export function ArchiveShell({
  initial,
  children,
}: {
  initial: ArchiveShellInitial;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const [data, setData] = useState<ArchiveData>(initial);
  const [loading, setLoading] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ items: MediaItem[]; path: string } | null>(null);
  const morePanelRef = useRef<HTMLDivElement>(null);
  const { links, request } = useLinkBatcher();

  const isActive = useCallback(
    (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)),
    [pathname],
  );

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    morePanelRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previousFocus?.focus?.();
    };
  }, [moreOpen]);

  const refresh = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      fetch("/api/media", { cache: "no-store" }).then((response) =>
        readJson<{ items: MediaItem[]; counts: MediaCounts; folders: ArchiveFolderSummary[] }>(response),
      ),
      fetch("/api/memories", { cache: "no-store" }).then((response) =>
        readJson<{ records: MemoryRecord[]; warnings: string[] }>(response),
      ),
      fetch("/api/timeline", { cache: "no-store" }).then((response) => readJson<Timeline>(response)),
    ]);

    const [mediaResult, memoriesResult, timelineResult] = results;
    setData((previous) => {
      const next: ArchiveData = {
        ...previous,
        errors: { ...previous.errors },
      };
      if (mediaResult.status === "fulfilled") {
        next.media = mediaResult.value.items ?? [];
        next.counts = mediaResult.value.counts ?? countByKind(next.media);
        next.folders = mediaResult.value.folders ?? [];
        next.errors.media = "";
      } else {
        next.errors.media = messageOf(mediaResult.reason, "The gallery could not be refreshed.");
      }
      if (memoriesResult.status === "fulfilled") {
        next.records = memoriesResult.value.records ?? [];
        next.warnings = memoriesResult.value.warnings ?? [];
        next.errors.memories = "";
      } else {
        next.errors.memories = messageOf(memoriesResult.reason, "Records could not be refreshed.");
      }
      if (timelineResult.status === "fulfilled") {
        next.timeline = timelineResult.value;
        next.errors.timeline = "";
      } else {
        next.errors.timeline = messageOf(timelineResult.reason, "The timeline could not be refreshed.");
      }
      return next;
    });
    setLoading(false);
    router.refresh();
  }, [router]);

  const openLightbox = useCallback(
    (path: string, items?: MediaItem[]) => {
      const pool = items && items.length > 0 ? items : data.media;
      if (pool.some((item) => item.path === path)) {
        setLightbox({ items: pool, path });
      } else if (data.media.some((item) => item.path === path)) {
        setLightbox({ items: data.media, path });
      }
    },
    [data.media],
  );

  const milestoneCount = useMemo(
    () => data.records.filter((record) => record.category === "milestone" || record.milestone !== null).length,
    [data.records],
  );
  const letterCount = useMemo(
    () => data.records.filter((record) => record.category === "letter").length,
    [data.records],
  );

  const nav: NavItem[] = [
    { href: "/", label: "Home", short: "Home", icon: HomeIcon },
    { href: "/gallery", label: "Gallery", short: "Gallery", icon: GalleryIcon, count: data.counts.image },
    {
      href: "/films",
      label: "Films & Sounds",
      short: "Films",
      icon: FilmIcon,
      count: data.counts.video + data.counts.audio,
    },
    { href: "/timeline", label: "Timeline", short: "Timeline", icon: TimelineIcon },
    { href: "/memories", label: "Memories", short: "Memories", icon: FeatherIcon, count: data.records.length },
    { href: "/milestones", label: "Milestones", icon: MilestoneIcon, count: milestoneCount },
    { href: "/family", label: "Family", icon: FamilyIcon },
    { href: "/letters", label: "Letters", icon: LetterIcon, count: letterCount },
    { href: "/archive", label: "Archive", icon: ArchiveIcon },
  ];

  const primaryNav = nav.filter((item) => ["/", "/gallery", "/films", "/memories"].includes(item.href));
  const moreNav = nav.filter((item) => !["/", "/gallery", "/films", "/memories"].includes(item.href));

  const contextValue = useMemo<ArchiveContextValue>(
    () => ({
      ...data,
      loading,
      links,
      requestLink: request,
      openLightbox,
      refresh,
    }),
    [data, loading, links, request, openLightbox, refresh],
  );

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/");
  }

  const lightboxIndex = lightbox ? lightbox.items.findIndex((item) => item.path === lightbox.path) : -1;

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Archive navigation">
        <Link href="/" className="sidebar-brand">
          <span className="monogram" aria-hidden="true">A</span>
          <span>
            <span className="brand-word">ARKANA</span>
            <span className="brand-sub">The Childhood Archive</span>
          </span>
        </Link>

        <nav className="side-nav" aria-label="Archive sections">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="side-link"
                aria-current={isActive(item.href) ? "page" : undefined}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {typeof item.count === "number" ? <span className="side-count">{item.count}</span> : null}
              </Link>
            );
          })}
        </nav>

        <div className="side-actions">
          <Link href="/upload" className="button brass block">
            <UploadIcon size={16} />
            Add to the archive
          </Link>
          <button type="button" className="button ghost block" onClick={logout}>
            Leave archive
          </button>
        </div>
        <p className="side-foot">A little life, kept with love.</p>
      </aside>

      <div className="app-main">
        <header className="mobile-topbar">
          <Link href="/" className="mobile-brand" aria-label="Arkana, the childhood archive">
            <span className="monogram" aria-hidden="true">A</span>
            <span>
              <span className="brand-word">ARKANA</span>
              <span className="brand-sub">The Childhood Archive</span>
            </span>
          </Link>
          <div className="mobile-actions">
            <Link href="/upload" className="icon-button" aria-label="Add to the archive">
              <UploadIcon size={19} />
            </Link>
            <button
              type="button"
              className="icon-button"
              aria-label="More archive sections"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
            >
              <MenuIcon size={20} />
            </button>
          </div>
        </header>

        <div className="content">
          <ArchiveProvider value={contextValue}>{children}</ArchiveProvider>
          <footer className="footer">
            Made with love. Preserved for a lifetime and beyond.
            <small>Originals remain in the family Dropbox · no AI interpretation in this release</small>
          </footer>
        </div>

        <nav className="bottomnav" aria-label="Primary sections">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined}>
                <Icon size={20} />
                {item.short ?? item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More archive sections"
            aria-expanded={moreOpen}
          >
            <MoreIcon size={20} />
            More
          </button>
        </nav>
      </div>

      {moreOpen ? (
        <div
          className="more-sheet"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setMoreOpen(false);
          }}
        >
          <div ref={morePanelRef} className="more-panel" role="dialog" aria-modal="true" aria-label="More archive sections">
            <div className="more-handle" aria-hidden="true" />
            <div className="more-grid">
              {moreNav.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="more-link"
                    aria-current={isActive(item.href) ? "page" : undefined}
                    onClick={() => setMoreOpen(false)}
                  >
                    <Icon size={18} />
                    {item.label}
                  </Link>
                );
              })}
              <Link href="/upload" className="more-link" onClick={() => setMoreOpen(false)}>
                <UploadIcon size={18} />
                Add to the archive
              </Link>
              <button
                type="button"
                className="more-link"
                onClick={() => {
                  setMoreOpen(false);
                  void logout();
                }}
              >
                <ExternalIcon size={18} />
                Leave archive
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {lightbox && lightboxIndex >= 0 ? (
        <Lightbox
          items={lightbox.items}
          index={lightboxIndex}
          links={links}
          requestLink={request}
          onClose={() => setLightbox(null)}
          onIndexChange={(index) => {
            const next = lightbox.items[index];
            if (next) setLightbox({ items: lightbox.items, path: next.path });
          }}
        />
      ) : null}
    </div>
  );
}
