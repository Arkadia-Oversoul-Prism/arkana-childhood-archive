import type { ArchiveFolderKey } from "@/lib/config";
import type { DropboxEntry } from "@/lib/dropbox";
import {
  AUDIO_EXTENSIONS,
  DOCUMENT_EXTENSIONS,
  IMAGE_EXTENSIONS,
  MEDIA_KINDS,
  SORT_KEYS,
  VIDEO_EXTENSIONS,
  extensionOfName,
  isMediaKind,
  isSortKey,
  mediaKindFromName,
  type MediaItem,
  type MediaKind,
  type SortKey,
} from "@/lib/shared";

export { AUDIO_EXTENSIONS, DOCUMENT_EXTENSIONS, IMAGE_EXTENSIONS, MEDIA_KINDS, SORT_KEYS, VIDEO_EXTENSIONS, isMediaKind, isSortKey };
export type { MediaItem, MediaKind, SortKey };

export function extensionOf(name: string): string {
  return extensionOfName(name);
}

export function mediaKindForName(name: string): MediaKind | null {
  return mediaKindFromName(name);
}

export function toMediaItem(entry: DropboxEntry, folder: ArchiveFolderKey | null): MediaItem | null {
  if (entry.tag !== "file") return null;
  const kind = mediaKindForName(entry.name);
  if (!kind) return null;
  return {
    id: entry.id ?? (entry.pathLower || entry.pathDisplay),
    name: entry.name,
    path: entry.pathLower || entry.pathDisplay,
    pathDisplay: entry.pathDisplay || entry.pathLower,
    kind,
    folder,
    extension: extensionOf(entry.name),
    size: entry.size ?? null,
    modified: entry.serverModified ?? null,
    clientModified: entry.clientModified ?? null,
  };
}

export { countByKind, filterAndSortMedia } from "@/lib/shared";
export type { MediaCounts } from "@/lib/shared";
