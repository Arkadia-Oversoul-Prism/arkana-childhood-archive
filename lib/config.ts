/**
 * Single place that reads environment configuration.
 * Everything here is server-only; none of these values may reach the browser.
 */

export const ARCHIVE_FOLDERS = {
  photographs: "02_PHOTOGRAPHS",
  video: "03_VIDEO",
  audio: "04_AUDIO",
  dailyMemories: "05_DAILY_MEMORIES",
  milestones: "06_MILESTONES",
  family: "07_FAMILY",
  letters: "08_LETTERS",
  arkanaContributions: "09_ARKANA_CONTRIBUTIONS",
  memoryIndex: "10_MEMORY_INDEX",
} as const;

export type ArchiveFolderKey = keyof typeof ARCHIVE_FOLDERS;

export const ARCHIVE_FOLDER_KEYS = Object.keys(ARCHIVE_FOLDERS) as ArchiveFolderKey[];

export const DEFAULT_ARCHIVE_ROOT = "/ARKANA_CHILDHOOD_ARCHIVE";

export const MIN_SESSION_SECRET_LENGTH = 32;

/** Trimmed archive root with exactly one leading slash and no trailing slash. */
export function normalizeArchiveRoot(root: string | undefined | null): string {
  const raw = (root ?? "").trim();
  if (!raw) return DEFAULT_ARCHIVE_ROOT;
  const withLeading = raw.startsWith("/") ? raw : `/${raw}`;
  const collapsed = withLeading.replace(/\/{2,}/g, "/");
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, "") : collapsed;
}

export function archiveRoot(): string {
  return normalizeArchiveRoot(process.env.DROPBOX_ARCHIVE_ROOT);
}

export function folderPath(key: ArchiveFolderKey): string {
  return `${archiveRoot()}/${ARCHIVE_FOLDERS[key]}`;
}

export type DropboxCredentials = {
  appKey: string;
  appSecret: string;
  refreshToken: string;
};

const DROPBOX_ENV_KEYS = ["DROPBOX_APP_KEY", "DROPBOX_APP_SECRET", "DROPBOX_REFRESH_TOKEN"] as const;

export function missingDropboxEnv(): string[] {
  return DROPBOX_ENV_KEYS.filter((key) => !process.env[key]?.trim());
}

export function dropboxCredentials(): DropboxCredentials | null {
  if (missingDropboxEnv().length > 0) return null;
  return {
    appKey: process.env.DROPBOX_APP_KEY!.trim(),
    appSecret: process.env.DROPBOX_APP_SECRET!.trim(),
    refreshToken: process.env.DROPBOX_REFRESH_TOKEN!.trim(),
  };
}

export function sessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  return secret && secret.length >= MIN_SESSION_SECRET_LENGTH ? secret : null;
}

export function familyPassword(): string | null {
  const password = process.env.FAMILY_ACCESS_PASSWORD;
  return password && password.length > 0 ? password : null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Arkana's birth date is family-documented data, never inferred. It is supplied
 * explicitly through the environment so the application can compute age at event
 * without inventing a date.
 */
export function arkanaBirthDate(): string | null {
  const value = process.env.ARKANA_BIRTH_DATE?.trim();
  if (!value || !ISO_DATE.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return value;
}
