import { ARCHIVE_FOLDERS, normalizeArchiveRoot, type ArchiveFolderKey } from "@/lib/config";

/**
 * Pure path-safety helpers. Every path that arrives from the browser is
 * re-derived and validated here before it reaches Dropbox.
 */

export function normalizeDropboxPath(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const collapsed = withLeading.replace(/\/{2,}/g, "/");
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") : collapsed;
}

/** Case-insensitive because Dropbox paths are case-insensitive. */
export function isInsideRoot(path: string, root: string): boolean {
  const normalizedPath = normalizeDropboxPath(path).toLowerCase();
  const normalizedRoot = normalizeDropboxPath(root).toLowerCase();
  return normalizedPath === normalizedRoot || normalizedPath.startsWith(`${normalizedRoot}/`);
}

export function folderKeyForPath(path: string, root: string): ArchiveFolderKey | null {
  const normalizedPath = normalizeDropboxPath(path).toLowerCase();
  const normalizedRoot = normalizeDropboxPath(root).toLowerCase();
  if (!normalizedPath.startsWith(`${normalizedRoot}/`)) return null;
  const relative = normalizedPath.slice(normalizedRoot.length + 1).split("/")[0];
  for (const [key, folder] of Object.entries(ARCHIVE_FOLDERS) as [ArchiveFolderKey, string][]) {
    if (folder.toLowerCase() === relative) return key;
  }
  return null;
}

const MEDIA_FOLDERS: ArchiveFolderKey[] = ["photographs", "video", "audio"];
const RECORD_FOLDERS: ArchiveFolderKey[] = ["dailyMemories", "milestones", "family", "letters", "arkanaContributions"];

export function isApprovedMediaPath(path: string, root: string): boolean {
  const key = folderKeyForPath(path, root);
  if (!key || !MEDIA_FOLDERS.includes(key)) return false;
  const relative = normalizeDropboxPath(path).slice(normalizeArchiveRoot(root).length + 1);
  return relative.split("/").length === 2;
}

export function isApprovedRecordPath(path: string, root: string): boolean {
  const key = folderKeyForPath(path, root);
  if (!key || !RECORD_FOLDERS.includes(key)) return false;
  const relative = normalizeDropboxPath(path).slice(normalizeArchiveRoot(root).length + 1);
  return relative.split("/").length === 2;
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

/**
 * Preserves the original filename while removing path traversal and characters
 * that Dropbox or HTTP headers cannot carry safely.
 */
export function sanitizeFilename(name: string): string | null {
  const cleaned = name
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(CONTROL_CHARS, "")
    .trim();

  if (!cleaned || cleaned === "." || cleaned === "..") return null;
  if (cleaned.includes("\u0000")) return null;
  if (Buffer.byteLength(cleaned, "utf8") > 255) return null;
  return cleaned;
}
