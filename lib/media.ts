import type { ArchiveFolderKey } from "@/lib/config";
import type { DropboxEntry } from "@/lib/dropbox";
import {
  MEDIA_KINDS,
  SORT_KEYS,
  isMediaKind,
  isSortKey,
  type MediaItem,
  type MediaKind,
  type SortKey,
} from "@/lib/shared";

export { MEDIA_KINDS, SORT_KEYS, isMediaKind, isSortKey };
export type { MediaItem, MediaKind, SortKey };

export const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "avif", "tif", "tiff", "bmp"];
export const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm", "mkv", "ogv"];
export const AUDIO_EXTENSIONS = ["mp3", "wav", "m4a", "aac", "ogg", "oga", "flac", "opus", "aiff", "aif"];
export const DOCUMENT_EXTENSIONS = ["pdf", "md", "markdown", "json", "txt", "rtf", "doc", "docx"];

export function extensionOf(name: string): string {
  const index = name.lastIndexOf(".");
  if (index <= 0 || index === name.length - 1) return "";
  return name.slice(index + 1).toLowerCase();
}

export function mediaKindForName(name: string): MediaKind | null {
  const ext = extensionOf(name);
  if (IMAGE_EXTENSIONS.includes(ext)) return "image";
  if (VIDEO_EXTENSIONS.includes(ext)) return "video";
  if (AUDIO_EXTENSIONS.includes(ext)) return "audio";
  if (DOCUMENT_EXTENSIONS.includes(ext)) return "document";
  return null;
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
