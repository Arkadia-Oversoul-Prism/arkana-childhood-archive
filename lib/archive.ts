import { ARCHIVE_FOLDERS, archiveRoot, folderPath, type ArchiveFolderKey } from "@/lib/config";
import { getTemporaryLink, listFolder, type DropboxEntry } from "@/lib/dropbox";
import { toMediaItem, type MediaItem } from "@/lib/media";
import { isApprovedMediaPath } from "@/lib/paths";

/** Folders whose files are media the gallery can display. */
export const MEDIA_FOLDERS: ArchiveFolderKey[] = ["photographs", "video", "audio"];

export type FolderSummary = {
  key: ArchiveFolderKey;
  name: string;
  path: string;
  count: number;
  error: string | null;
};

export type ArchiveListing = {
  items: MediaItem[];
  folders: FolderSummary[];
  root: string;
};

/**
 * Reads the three media folders. A missing folder contributes nothing and
 * reports its own status instead of failing the whole archive.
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
      folders.push({ key, name: ARCHIVE_FOLDERS[key], path, count: files.length, error: null });
    } catch (error) {
      folders.push({
        key,
        name: ARCHIVE_FOLDERS[key],
        path,
        count: 0,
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
