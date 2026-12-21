import {
  ARCHIVE_FOLDER_KEYS,
  ARCHIVE_FOLDERS,
  archiveRoot,
  folderPath,
  type ArchiveFolderKey,
} from "@/lib/config";
import {
  downloadTextFile,
  getFolderPresence,
  getTemporaryLink,
  isDropboxConfigured,
  listFolder,
  type DropboxEntry,
} from "@/lib/dropbox";
import { extensionOf, mediaKindForName, toMediaItem, type MediaItem } from "@/lib/media";
import { listMemoryRecords } from "@/lib/memories";
import { isApprovedMediaPath } from "@/lib/paths";
import {
  countByKind,
  type ArchiveFileEntry,
  type ArchiveFolderOverview,
  type ArchiveOverview,
  type ArchiveRecentEntry,
  type FamilyFolderBundle,
  type FolderStatus,
  type LetterFile,
  type LettersBundle,
  type MemoryRecord,
} from "@/lib/shared";

/** Folders whose files are media the gallery can display. */
export const MEDIA_FOLDERS: ArchiveFolderKey[] = ["photographs", "video", "audio"];

/** Folders that hold portable record files written by this application. */
export const RECORD_FOLDERS: ArchiveFolderKey[] = [
  "dailyMemories",
  "milestones",
  "family",
  "letters",
  "arkanaContributions",
];

export type FolderSummary = {
  key: ArchiveFolderKey;
  name: string;
  path: string;
  count: number;
  status: FolderStatus;
  error: string | null;
};

export type ArchiveListing = {
  items: MediaItem[];
  folders: FolderSummary[];
  root: string;
};

function statusFor(hasFiles: boolean, presence: Awaited<ReturnType<typeof getFolderPresence>>): FolderStatus {
  if (hasFiles) return "ok";
  if (presence === "present") return "empty";
  if (presence === "missing") return "missing";
  return "error";
}

/**
 * Reads the three media folders. A missing folder contributes nothing and
 * reports its own status instead of failing the whole archive. An empty folder
 * is never confused with a missing one.
 */
export async function listArchiveMedia(): Promise<ArchiveListing> {
  const root = archiveRoot();
  const folders: FolderSummary[] = [];
  const items: MediaItem[] = [];

  for (const key of MEDIA_FOLDERS) {
    const path = folderPath(key);
    try {
      const entries = await listFolder(path);
      const files = entries.filter((entry) => entry.tag === "file");
      for (const entry of files) {
        const item = toMediaItem(entry, key);
        if (item) items.push(item);
      }
      const presence = files.length > 0 ? "present" : await getFolderPresence(path);
      folders.push({
        key,
        name: ARCHIVE_FOLDERS[key],
        path,
        count: files.length,
        status: statusFor(files.length > 0, presence),
        error: null,
      });
    } catch (error) {
      folders.push({
        key,
        name: ARCHIVE_FOLDERS[key],
        path,
        count: 0,
        status: "error",
        error: error instanceof Error ? error.message : "This folder could not be read.",
      });
    }
  }

  return { items, folders, root };
}

export type FolderContents = {
  key: ArchiveFolderKey;
  name: string;
  path: string;
  entries: { name: string; path: string; isFolder: boolean; size: number | null; modified: string | null }[];
};

export async function listFolderContents(key: ArchiveFolderKey): Promise<FolderContents> {
  const path = folderPath(key);
  const entries: DropboxEntry[] = await listFolder(path);
  return {
    key,
    name: ARCHIVE_FOLDERS[key],
    path,
    entries: entries
      .filter((entry) => entry.tag === "file" || entry.tag === "folder")
      .map((entry) => ({
        name: entry.name,
        path: entry.pathDisplay || entry.pathLower,
        isFolder: entry.tag === "folder",
        size: entry.size ?? null,
        modified: entry.serverModified ?? null,
      })),
  };
}

/** Validates that a browser-supplied path is an approved media file, then mints a link. */
export async function temporaryLinkForMediaPath(path: string): Promise<string> {
  const root = archiveRoot();
  if (!isApprovedMediaPath(path, root)) {
    throw new Error("That file is not part of an approved media folder.");
  }
  return getTemporaryLink(path);
}

const RECORD_FILE = /^(mem_[a-z0-9]{6,32})\.(json|md)$/;

/**
 * A transparent, read-only overview of the whole nine-folder archive.
 * Every folder reports its own status so a failed request is never shown as an
 * empty archive.
 */
export async function listArchiveOverview(): Promise<ArchiveOverview> {
  const root = archiveRoot();
  const folders: ArchiveFolderOverview[] = [];
  const recentPool: ArchiveRecentEntry[] = [];
  const mediaItems: MediaItem[] = [];
  const recordIds = new Set<string>();
  const warnings: string[] = [];

  for (const key of ARCHIVE_FOLDER_KEYS) {
    const path = folderPath(key);
    const isMediaFolder = MEDIA_FOLDERS.includes(key);
    const isRecordFolder = RECORD_FOLDERS.includes(key);
    try {
      const entries = await listFolder(path);
      const files = entries.filter((entry) => entry.tag === "file");
      const mapped: ArchiveFileEntry[] = files.map((entry) => {
        const item = isMediaFolder ? toMediaItem(entry, key) : null;
        if (item) mediaItems.push(item);
        const kind: ArchiveFileEntry["kind"] = item
          ? item.kind
          : isRecordFolder
            ? "record"
            : mediaKindForName(entry.name) ?? "other";
        return {
          name: entry.name,
          path: entry.pathDisplay || entry.pathLower,
          size: entry.size ?? null,
          modified: entry.serverModified ?? null,
          kind,
        };
      });

      if (isRecordFolder) {
        for (const file of mapped) {
          const match = RECORD_FILE.exec(file.name);
          if (match) recordIds.add(match[1]);
        }
      }

      const presence = mapped.length > 0 ? "present" : await getFolderPresence(path);
      folders.push({
        key,
        name: ARCHIVE_FOLDERS[key],
        path,
        count: mapped.length,
        status: statusFor(mapped.length > 0, presence),
        error: null,
        entries: mapped,
      });
      for (const entry of mapped) {
        recentPool.push({ ...entry, folder: ARCHIVE_FOLDERS[key], folderKey: key });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "This folder could not be read.";
      warnings.push(`${ARCHIVE_FOLDERS[key]}: ${message}`);
      folders.push({
        key,
        name: ARCHIVE_FOLDERS[key],
        path,
        count: 0,
        status: "error",
        error: message,
        entries: [],
      });
    }
  }

  const recent = recentPool
    .filter((entry) => entry.modified)
    .sort((a, b) => (b.modified ?? "").localeCompare(a.modified ?? ""))
    .slice(0, 12);

  return {
    root,
    folders,
    mediaCounts: countByKind(mediaItems),
    recordCount: recordIds.size,
    recent,
    configured: isDropboxConfigured(),
    warnings,
  };
}

const TEXT_LETTER_EXTENSIONS = new Set(["txt", "text", "md", "markdown", "json"]);
const MAX_LETTER_BYTES = 256 * 1024;
const MAX_LETTER_FILES = 60;

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * Letters are portable records (category `letter`) plus any files the family
 * keeps directly in 08_LETTERS. Text files are read server-side for a proper
 * reading experience; other formats stay as named keepsakes in Dropbox.
 */
export async function listLetters(): Promise<LettersBundle> {
  const warnings: string[] = [];
  let records: MemoryRecord[] = [];
  try {
    const result = await listMemoryRecords();
    records = result.records.filter((record) => record.category === "letter");
    warnings.push(...result.warnings);
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : "Letter records could not be read.");
  }

  const path = folderPath("letters");
  let entries: DropboxEntry[] = [];
  try {
    entries = await listFolder(path);
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : "The letters folder could not be read.");
  }

  const files = entries
    .filter((entry) => entry.tag === "file" && !RECORD_FILE.test(entry.name))
    .slice(0, MAX_LETTER_FILES);

  const mapped = await mapWithConcurrency(files, 4, async (entry): Promise<LetterFile> => {
    const filePath = entry.pathDisplay || entry.pathLower;
    const extension = extensionOf(entry.name);
    let text: string | null = null;
    if (TEXT_LETTER_EXTENSIONS.has(extension) && (entry.size ?? 0) <= MAX_LETTER_BYTES) {
      try {
        text = await downloadTextFile(filePath);
      } catch {
        text = null;
      }
    }
    return {
      name: entry.name,
      path: filePath,
      size: entry.size ?? null,
      modified: entry.serverModified ?? null,
      text,
    };
  });

  return { records, files: mapped, warnings };
}

/** Files the family keeps directly in 07_FAMILY, with an honest status. */
export async function listFamilyFolder(): Promise<FamilyFolderBundle> {
  const path = folderPath("family");
  try {
    const entries = await listFolder(path);
    const files = entries.filter((entry) => entry.tag === "file");
    const presence = files.length > 0 ? "present" : await getFolderPresence(path);
    return {
      key: "family",
      name: ARCHIVE_FOLDERS.family,
      path,
      entries: files.map((entry) => ({
        name: entry.name,
        path: entry.pathDisplay || entry.pathLower,
        size: entry.size ?? null,
        modified: entry.serverModified ?? null,
        kind: mediaKindForName(entry.name) ?? "other",
      })),
      status: statusFor(files.length > 0, presence),
      error: null,
    };
  } catch (error) {
    return {
      key: "family",
      name: ARCHIVE_FOLDERS.family,
      path,
      entries: [],
      status: "error",
      error: error instanceof Error ? error.message : "This folder could not be read.",
    };
  }
}
