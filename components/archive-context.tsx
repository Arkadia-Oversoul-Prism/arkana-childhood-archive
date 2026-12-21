"use client";

import { createContext, useContext } from "react";
import type {
  ArchiveFolderSummary,
  MediaCounts,
  MediaItem,
  MemoryRecord,
  Timeline,
} from "@/lib/shared";

export type ArchiveData = {
  media: MediaItem[];
  counts: MediaCounts;
  folders: ArchiveFolderSummary[];
  records: MemoryRecord[];
  timeline: Timeline | null;
  warnings: string[];
  errors: { media: string; memories: string; timeline: string };
};

export type ArchiveContextValue = ArchiveData & {
  loading: boolean;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  openLightbox: (path: string, items?: MediaItem[]) => void;
  refresh: () => Promise<void>;
};

const ArchiveContext = createContext<ArchiveContextValue | null>(null);

export function ArchiveProvider({
  value,
  children,
}: {
  value: ArchiveContextValue;
  children: React.ReactNode;
}) {
  return <ArchiveContext.Provider value={value}>{children}</ArchiveContext.Provider>;
}

export function useArchive(): ArchiveContextValue {
  const value = useContext(ArchiveContext);
  if (!value) throw new Error("useArchive must be used inside the archive shell.");
  return value;
}
