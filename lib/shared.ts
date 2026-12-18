/**
 * Types and constants shared by the browser and the server.
 * This module must stay free of Node built-ins, Dropbox, and environment access.
 */

export type MediaKind = "image" | "video" | "audio" | "document";

export const MEDIA_KINDS: MediaKind[] = ["image", "video", "audio", "document"];

export function isMediaKind(value: unknown): value is MediaKind {
  return typeof value === "string" && (MEDIA_KINDS as string[]).includes(value);
}

export type MediaItem = {
  id: string;
  name: string;
  path: string;
  pathDisplay: string;
  kind: MediaKind;
  folder: string | null;
  extension: string;
  size: number | null;
  modified: string | null;
  clientModified: string | null;
};

export type SortKey = "date_desc" | "date_asc" | "name_asc" | "name_desc";

export const SORT_KEYS: SortKey[] = ["date_desc", "date_asc", "name_asc", "name_desc"];

export function isSortKey(value: string | null | undefined): value is SortKey {
  return typeof value === "string" && (SORT_KEYS as string[]).includes(value);
}

export const SORT_LABELS: Record<SortKey, string> = {
  date_desc: "Newest first",
  date_asc: "Oldest first",
  name_asc: "Name A–Z",
  name_desc: "Name Z–A",
};

export type MemoryCategory = "memory" | "milestone" | "family" | "letter" | "contribution";

export const MEMORY_CATEGORIES: MemoryCategory[] = ["memory", "milestone", "family", "letter", "contribution"];

export const CATEGORY_LABELS: Record<MemoryCategory, string> = {
  memory: "Daily memory",
  milestone: "Milestone",
  family: "Family",
  letter: "Letter",
  contribution: "Arkana contribution",
};

export function isMemoryCategory(value: unknown): value is MemoryCategory {
  return typeof value === "string" && (MEMORY_CATEGORIES as string[]).includes(value);
}

export type AiSuggestion = {
  text: string;
  source: string;
  generatedAt: string;
  approved: boolean;
};

export type MilestoneRef = { stage: string; label: string } | null;

export type MemoryRecord = {
  id: string;
  title: string;
  date: string | null;
  dateApproximate: boolean;
  dateUnknown: boolean;
  category: MemoryCategory;
  narrative: string;
  mediaPaths: string[];
  tags: string[];
  contributor: string;
  createdAt: string;
  updatedAt: string;
  milestone: MilestoneRef;
  aiSuggestions: AiSuggestion[];
};

export type AgeAtEvent = {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  label: string;
  beforeBirth: boolean;
};

export type TimelineEntry = {
  id: string;
  title: string;
  category: MemoryCategory;
  date: string | null;
  dateLabel: string;
  dateApproximate: boolean;
  dateUnknown: boolean;
  age: AgeAtEvent | null;
  ageLabel: string | null;
  year: string | null;
  month: string | null;
  milestone: MilestoneRef;
  mediaPaths: string[];
  narrative: string;
  tags: string[];
  contributor: string;
};

export type TimelineMonth = { key: string; label: string; entries: TimelineEntry[] };
export type TimelineYear = { key: string; label: string; months: TimelineMonth[] };

export type Timeline = {
  birthDate: string | null;
  entries: TimelineEntry[];
  undated: TimelineEntry[];
  years: TimelineYear[];
  milestones: TimelineEntry[];
  approximateCount: number;
  unknownCount: number;
};

export type UploadFolderKey = "photographs" | "video" | "audio";

export const UPLOAD_FOLDERS: UploadFolderKey[] = ["photographs", "video", "audio"];

export type UploadFolderMeta = {
  key: UploadFolderKey;
  label: string;
  description: string;
  accept: string;
  maxMegabytes: number;
};

export const UPLOAD_FOLDER_META: UploadFolderMeta[] = [
  {
    key: "photographs",
    label: "Photographs",
    description: "Stills, scans and phone photographs.",
    accept: ".jpg,.jpeg,.png,.gif,.webp,.heic,.heif,.avif,.tif,.tiff,.bmp",
    maxMegabytes: 50,
  },
  {
    key: "video",
    label: "Video",
    description: "Moving memories, from first steps to family films.",
    accept: ".mp4,.mov,.m4v,.webm,.mkv,.ogv",
    maxMegabytes: 500,
  },
  {
    key: "audio",
    label: "Audio",
    description: "Voice notes, songs and sounds of the house.",
    accept: ".mp3,.wav,.m4a,.aac,.ogg,.oga,.flac,.opus,.aiff,.aif",
    maxMegabytes: 200,
  },
];

export type MediaCounts = {
  all: number;
  image: number;
  video: number;
  audio: number;
  document: number;
};

export function countByKind(items: MediaItem[]): MediaCounts {
  return {
    all: items.length,
    image: items.filter((item) => item.kind === "image").length,
    video: items.filter((item) => item.kind === "video").length,
    audio: items.filter((item) => item.kind === "audio").length,
    document: items.filter((item) => item.kind === "document").length,
  };
}

export function filterAndSortMedia(
  items: MediaItem[],
  query: { kind?: MediaKind | "all"; query?: string; sort?: SortKey },
): MediaItem[] {
  const needle = (query.query ?? "").trim().toLowerCase();
  const kind = query.kind ?? "all";
  const filtered = items.filter((item) => {
    if (kind !== "all" && item.kind !== kind) return false;
    if (!needle) return true;
    return item.name.toLowerCase().includes(needle);
  });

  const sort = query.sort ?? "date_desc";
  return [...filtered].sort((a, b) => {
    if (sort === "name_asc" || sort === "name_desc") {
      const order = a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
      return sort === "name_asc" ? order : -order;
    }
    const aTime = a.modified ? Date.parse(a.modified) : 0;
    const bTime = b.modified ? Date.parse(b.modified) : 0;
    return sort === "date_asc" ? aTime - bTime : bTime - aTime;
  });
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}
