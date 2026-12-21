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

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Date-only values describe a calendar day, not an instant. Formatting them in
 * UTC keeps the documented day from shifting for family members west of UTC.
 */
function calendarFormat(iso: string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    ...options,
    ...(CALENDAR_DATE.test(iso) ? { timeZone: "UTC" as const } : {}),
  }).format(date);
}

export function formatDate(iso: string | null): string {
  if (!iso) return "";
  return calendarFormat(iso, { day: "numeric", month: "long", year: "numeric" });
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return "";
  return calendarFormat(iso, { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDayMonth(iso: string | null): string {
  if (!iso) return "";
  return calendarFormat(iso, { day: "numeric", month: "long" });
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function isVisualKind(kind: MediaKind): boolean {
  return kind === "image" || kind === "video";
}

export const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "avif", "tif", "tiff", "bmp"];
export const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm", "mkv", "ogv"];
export const AUDIO_EXTENSIONS = ["mp3", "wav", "m4a", "aac", "ogg", "oga", "flac", "opus", "aiff", "aif"];
export const DOCUMENT_EXTENSIONS = ["pdf", "md", "markdown", "json", "txt", "rtf", "doc", "docx"];

export function extensionOfName(name: string): string {
  const index = name.lastIndexOf(".");
  if (index <= 0 || index === name.length - 1) return "";
  return name.slice(index + 1).toLowerCase();
}

export function mediaKindFromName(name: string): MediaKind | null {
  const extension = extensionOfName(name);
  if (IMAGE_EXTENSIONS.includes(extension)) return "image";
  if (VIDEO_EXTENSIONS.includes(extension)) return "video";
  if (AUDIO_EXTENSIONS.includes(extension)) return "audio";
  if (DOCUMENT_EXTENSIONS.includes(extension)) return "document";
  return null;
}

/* ---------------------------------------------------------------- dates --- */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar date in YYYY-MM-DD form; never a guessed or rolled-over one. */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const FILENAME_DATE = /(\d{4})-(\d{2})-(\d{2})/;

/**
 * The best documented date for a media file: a date written into its name by
 * the family, otherwise the file's own Dropbox modification date.
 */
export function mediaDate(item: MediaItem): string | null {
  const match = FILENAME_DATE.exec(item.name);
  if (match) {
    const candidate = `${match[1]}-${match[2]}-${match[3]}`;
    if (isIsoDate(candidate)) return candidate;
  }
  if (item.modified) {
    const date = new Date(item.modified);
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10);
  }
  return null;
}

export function mediaYear(item: MediaItem): string | null {
  const date = mediaDate(item);
  return date ? date.slice(0, 4) : null;
}

export function sortMediaByDate(items: MediaItem[], direction: "asc" | "desc" = "desc"): MediaItem[] {
  return [...items].sort((a, b) => {
    const aKey = mediaDate(a) ?? "";
    const bKey = mediaDate(b) ?? "";
    return direction === "asc" ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey);
  });
}

export function groupMediaByYear(items: MediaItem[]): { year: string; items: MediaItem[] }[] {
  const groups = new Map<string, MediaItem[]>();
  for (const item of sortMediaByDate(items)) {
    const year = mediaYear(item) ?? "Undated";
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year)!.push(item);
  }
  return [...groups.entries()].map(([year, groupItems]) => ({ year, items: groupItems }));
}

export function availableYears(items: MediaItem[]): string[] {
  const years = new Set<string>();
  for (const item of items) {
    const year = mediaYear(item);
    if (year) years.add(year);
  }
  return [...years].sort((a, b) => b.localeCompare(a));
}

/* ------------------------------------------------------------- records --- */

export function recordSortKey(record: MemoryRecord): string {
  return record.date ?? record.createdAt;
}

export function sortRecordsByDate(records: MemoryRecord[], direction: "asc" | "desc" = "desc"): MemoryRecord[] {
  return [...records].sort((a, b) => {
    const aKey = recordSortKey(a);
    const bKey = recordSortKey(b);
    return direction === "asc" ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey);
  });
}

export type ContributorSummary = {
  name: string;
  total: number;
  memory: number;
  milestone: number;
  family: number;
  letter: number;
  contribution: number;
  media: number;
};

export type ContributorBreakdown = {
  contributors: ContributorSummary[];
  unrecorded: number;
};

/**
 * Aggregates only the contributors the family actually wrote down. A record
 * without a contributor is counted separately rather than assigned to anyone.
 */
export function contributorBreakdown(records: MemoryRecord[]): ContributorBreakdown {
  const map = new Map<string, ContributorSummary>();
  let unrecorded = 0;
  for (const record of records) {
    const name = record.contributor.trim();
    if (!name) {
      unrecorded += 1;
      continue;
    }
    const summary =
      map.get(name) ??
      { name, total: 0, memory: 0, milestone: 0, family: 0, letter: 0, contribution: 0, media: 0 };
    summary.total += 1;
    summary[record.category] += 1;
    summary.media += record.mediaPaths.length;
    map.set(name, summary);
  }
  return {
    contributors: [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    unrecorded,
  };
}

/* --------------------------------------------------------- thumbnails --- */

export type ThumbnailSize = "w256h256" | "w480h320" | "w1024h768";

export const THUMBNAIL_SIZES: ThumbnailSize[] = ["w256h256", "w480h320", "w1024h768"];

export function isThumbnailSize(value: unknown): value is ThumbnailSize {
  return typeof value === "string" && (THUMBNAIL_SIZES as string[]).includes(value);
}

/** Same-origin, session-protected thumbnail URL. Never a public Dropbox link. */
export function thumbnailSrc(path: string, size: ThumbnailSize = "w480h320"): string {
  return `/api/media/thumbnail?path=${encodeURIComponent(path)}&size=${size}`;
}

/* ------------------------------------------------- archive overview --- */

export type FolderStatus = "ok" | "empty" | "missing" | "error";

export const FOLDER_STATUS_LABELS: Record<FolderStatus, string> = {
  ok: "Available",
  empty: "Empty",
  missing: "Not found",
  error: "Unavailable",
};

export type ArchiveFolderSummary = {
  key: string;
  name: string;
  path: string;
  count: number;
  status: FolderStatus;
  error: string | null;
};

export type ArchiveFileEntry = {
  name: string;
  path: string;
  size: number | null;
  modified: string | null;
  kind: MediaKind | "record" | "other";
};

export type ArchiveFolderOverview = ArchiveFolderSummary & {
  entries: ArchiveFileEntry[];
};

export type ArchiveRecentEntry = ArchiveFileEntry & { folder: string; folderKey: string };

export type ArchiveOverview = {
  root: string;
  folders: ArchiveFolderOverview[];
  mediaCounts: MediaCounts;
  recordCount: number;
  recent: ArchiveRecentEntry[];
  configured: boolean;
  warnings: string[];
};

export type LetterFile = {
  name: string;
  path: string;
  size: number | null;
  modified: string | null;
  text: string | null;
};

export type LettersBundle = {
  records: MemoryRecord[];
  files: LetterFile[];
  warnings: string[];
};

export type FamilyFolderBundle = {
  key: string;
  name: string;
  path: string;
  entries: ArchiveFileEntry[];
  status: FolderStatus;
  error: string | null;
};
