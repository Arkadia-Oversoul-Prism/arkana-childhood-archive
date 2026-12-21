import { Dropbox, DropboxAuth, DropboxResponseError } from "dropbox";
import type { files } from "dropbox";
import { dropboxCredentials } from "@/lib/config";
import type { ThumbnailSize } from "@/lib/shared";

/**
 * Server-only Dropbox boundary.
 *
 * - Authentication uses the official SDK's OAuth refresh-token flow.
 * - Nothing in this module may be imported from a client component.
 * - No destructive operation (delete, move, rename) is exposed by design.
 */

export type DropboxEntry = {
  tag: "file" | "folder" | "deleted" | "other";
  name: string;
  pathLower: string;
  pathDisplay: string;
  id?: string;
  rev?: string;
  size?: number;
  serverModified?: string;
  clientModified?: string;
};

export class DropboxNotConfiguredError extends Error {
  readonly code = "dropbox_not_configured";
  constructor() {
    super("Dropbox is not configured. Set DROPBOX_APP_KEY, DROPBOX_APP_SECRET and DROPBOX_REFRESH_TOKEN.");
  }
}

export class DropboxUnavailableError extends Error {
  readonly code = "dropbox_unavailable";
  constructor(message = "Dropbox could not be reached.", readonly cause?: unknown) {
    super(message);
  }
}

const METADATA_TTL_MS = 30_000;

let cachedAuth: DropboxAuth | null = null;

function isRawBody(body: unknown): boolean {
  return (
    typeof body === "string" ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body) ||
    (typeof Blob !== "undefined" && body instanceof Blob) ||
    (typeof FormData !== "undefined" && body instanceof FormData) ||
    (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) ||
    (typeof ReadableStream !== "undefined" && body instanceof ReadableStream)
  );
}

/**
 * Dropbox's OAuth token endpoint requires application/x-www-form-urlencoded.
 * The SDK supplies token parameters as a plain object when dataOnBody is true;
 * encode only that endpoint as form data. Dropbox API RPC endpoints continue
 * to receive JSON bodies.
 */
const sdkFetch: typeof fetch = (input, init) => {
  const requestUrl =
    typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (requestUrl && new URL(requestUrl).pathname === "/oauth2/token" && init?.body != null) {
    const params =
      init.body instanceof URLSearchParams
        ? init.body
        : new URLSearchParams(
            Object.entries(init.body as unknown as Record<string, unknown>)
              .filter(([, value]) => value !== undefined && value !== null)
              .map(([key, value]) => [key, String(value)]),
          );
    const headers = new Headers(init.headers);
    headers.set("content-type", "application/x-www-form-urlencoded");
    return globalThis.fetch(input, { ...init, headers, body: params.toString() });
  }
  if (init && init.body != null && !isRawBody(init.body)) {
    return globalThis.fetch(input, { ...init, body: JSON.stringify(init.body) });
  }
  return globalThis.fetch(input, init);
};
let cachedAuthFingerprint = "";
let cachedClient: Dropbox | null = null;

function authFingerprint(): string {
  const creds = dropboxCredentials();
  if (!creds) return "";
  return `${creds.appKey}:${creds.appSecret}:${creds.refreshToken.slice(-8)}`;
}

/** Exposed for tests so a new credential set is picked up. */
export function resetDropboxClient() {
  cachedAuth = null;
  cachedClient = null;
  cachedAuthFingerprint = "";
  metadataCache.clear();
  thumbnailCache.clear();
  healthCache = null;
}

export function getDropboxClient(): Dropbox {
  const creds = dropboxCredentials();
  if (!creds) throw new DropboxNotConfiguredError();
  const fingerprint = authFingerprint();
  if (cachedClient && cachedAuth && cachedAuthFingerprint === fingerprint) return cachedClient;

  cachedAuth = new DropboxAuth({
    clientId: creds.appKey,
    clientSecret: creds.appSecret,
    refreshToken: creds.refreshToken,
    // Keep credentials out of the token URL so they never land in request logs.
    dataOnBody: true,
    fetch: sdkFetch,
  });
  cachedClient = new Dropbox({ auth: cachedAuth });
  cachedAuthFingerprint = fingerprint;
  return cachedClient;
}

export function isDropboxConfigured(): boolean {
  return dropboxCredentials() !== null;
}

function errorSummary(error: unknown): string {
  if (error instanceof DropboxResponseError) {
    const payload = error.error as { error_summary?: unknown } | undefined;
    if (typeof payload?.error_summary === "string") return payload.error_summary;
  }
  if (error instanceof Error) return error.message;
  return "unknown";
}

export function isPathNotFound(error: unknown): boolean {
  return errorSummary(error).startsWith("path/not_found");
}

export function isConflict(error: unknown): boolean {
  return errorSummary(error).startsWith("path/conflict");
}

export function isInsufficientScope(error: unknown): boolean {
  return errorSummary(error).startsWith("missing_scope");
}

export function describeDropboxError(error: unknown): string {
  if (error instanceof DropboxNotConfiguredError) return error.message;
  if (error instanceof DropboxResponseError) {
    const summary = errorSummary(error);
    if (summary.startsWith("path/not_found")) return "That folder or file was not found in Dropbox.";
    if (summary.startsWith("missing_scope")) return "The Dropbox app is missing a required permission scope.";
    if (error.status === 401) return "Dropbox rejected the archive credentials.";
    if (error.status === 429) return "Dropbox asked the archive to slow down. Try again shortly.";
    return "Dropbox returned an error for this request.";
  }
  return "The Dropbox library could not be reached.";
}

function toEntry(entry: Record<string, unknown>): DropboxEntry | null {
  const tag = entry[".tag"];
  const name = typeof entry.name === "string" ? entry.name : "";
  if (!name) return null;
  return {
    tag: tag === "file" || tag === "folder" || tag === "deleted" ? tag : "other",
    name,
    pathLower: typeof entry.path_lower === "string" ? entry.path_lower : "",
    pathDisplay: typeof entry.path_display === "string" ? entry.path_display : "",
    id: typeof entry.id === "string" ? entry.id : undefined,
    rev: typeof entry.rev === "string" ? entry.rev : undefined,
    size: typeof entry.size === "number" ? entry.size : undefined,
    serverModified: typeof entry.server_modified === "string" ? entry.server_modified : undefined,
    clientModified: typeof entry.client_modified === "string" ? entry.client_modified : undefined,
  };
}

type MetadataCacheEntry = { expires: number; entries: DropboxEntry[] };
const metadataCache = new Map<string, MetadataCacheEntry>();

export function invalidateMetadataCache(pathPrefix?: string) {
  if (!pathPrefix) {
    metadataCache.clear();
    return;
  }
  for (const key of metadataCache.keys()) {
    if (key === pathPrefix || key.startsWith(`${pathPrefix}/`)) metadataCache.delete(key);
  }
}

/**
 * Lists one Dropbox folder, following pagination cursors until exhausted.
 * A missing folder yields an empty list rather than an error, so an archive with
 * only some of the standard folders still works.
 */
export async function listFolder(path: string, options: { useCache?: boolean } = {}): Promise<DropboxEntry[]> {
  const useCache = options.useCache !== false;
  if (useCache) {
    const cached = metadataCache.get(path);
    if (cached && cached.expires > Date.now()) return cached.entries;
  }

  const dbx = getDropboxClient();
  const entries: DropboxEntry[] = [];
  try {
    let response = await dbx.filesListFolder({ path, recursive: false, limit: 2000 });
    for (const raw of response.result.entries) {
      const entry = toEntry(raw as unknown as Record<string, unknown>);
      if (entry) entries.push(entry);
    }
    let cursor = response.result.cursor;
    let hasMore = response.result.has_more;
    while (hasMore) {
      response = await dbx.filesListFolderContinue({ cursor });
      for (const raw of response.result.entries) {
        const entry = toEntry(raw as unknown as Record<string, unknown>);
        if (entry) entries.push(entry);
      }
      cursor = response.result.cursor;
      hasMore = response.result.has_more;
    }
  } catch (error) {
    if (isPathNotFound(error)) {
      metadataCache.set(path, { expires: Date.now() + METADATA_TTL_MS, entries: [] });
      return [];
    }
    throw new DropboxUnavailableError(describeDropboxError(error), error);
  }

  metadataCache.set(path, { expires: Date.now() + METADATA_TTL_MS, entries });
  return entries;
}

export async function getTemporaryLink(path: string): Promise<string> {
  const dbx = getDropboxClient();
  try {
    const response = await dbx.filesGetTemporaryLink({ path });
    return response.result.link;
  } catch (error) {
    if (isPathNotFound(error)) throw new DropboxUnavailableError("That file is no longer in the archive.", error);
    throw new DropboxUnavailableError(describeDropboxError(error), error);
  }
}

export async function getFileMetadata(path: string): Promise<DropboxEntry | null> {
  const dbx = getDropboxClient();
  try {
    const response = await dbx.filesGetMetadata({ path });
    return toEntry(response.result as unknown as Record<string, unknown>);
  } catch (error) {
    if (isPathNotFound(error)) return null;
    throw new DropboxUnavailableError(describeDropboxError(error), error);
  }
}

/** Whether a folder is present, missing, or temporarily unreadable. */
export type FolderPresence = "present" | "missing" | "error";

export async function getFolderPresence(path: string): Promise<FolderPresence> {
  try {
    const entry = await getFileMetadata(path);
    if (!entry) return "missing";
    return entry.tag === "folder" ? "present" : "error";
  } catch {
    return "error";
  }
}

export type ThumbnailResult = { data: Buffer; contentType: string };

const THUMBNAIL_TTL_MS = 10 * 60 * 1000;
const THUMBNAIL_CACHE_MAX = 160;
type ThumbnailCacheEntry = { expires: number; data: Buffer; contentType: string };
const thumbnailCache = new Map<string, ThumbnailCacheEntry>();

function rememberThumbnail(key: string, value: ThumbnailCacheEntry) {
  if (thumbnailCache.size >= THUMBNAIL_CACHE_MAX) {
    const oldest = thumbnailCache.keys().next().value;
    if (oldest) thumbnailCache.delete(oldest);
  }
  thumbnailCache.set(key, value);
}

/**
 * Dropbox-generated thumbnail. Bounded in-process cache, private to the server.
 * Returns null when a file simply has no preview (unsupported type, too large),
 * so callers can fall back without treating it as an archive failure.
 */
export async function getThumbnail(path: string, size: ThumbnailSize = "w480h320"): Promise<ThumbnailResult | null> {
  const key = `${size}:${path.toLowerCase()}`;
  const cached = thumbnailCache.get(key);
  if (cached && cached.expires > Date.now()) return { data: cached.data, contentType: cached.contentType };

  const dbx = getDropboxClient();
  try {
    const response = await dbx.filesGetThumbnailV2({
      resource: { ".tag": "path", path },
      format: { ".tag": "jpeg" },
      size: { ".tag": size },
      mode: { ".tag": "bestfit" },
      exclude_media_info: true,
    });
    const result = response.result as { fileBinary?: Buffer; fileBlob?: Blob };
    const binary = result.fileBinary;
    if (!binary || binary.length === 0) return null;
    const contentType = response.headers.get("content-type") ?? "image/jpeg";
    const value = { expires: Date.now() + THUMBNAIL_TTL_MS, data: binary, contentType };
    rememberThumbnail(key, value);
    return { data: binary, contentType };
  } catch (error) {
    if (isPathNotFound(error)) return null;
    if (error instanceof DropboxResponseError && (error.status === 401 || error.status === 429 || error.status >= 500)) {
      throw new DropboxUnavailableError(describeDropboxError(error), error);
    }
    return null;
  }
}

const SINGLE_UPLOAD_LIMIT = 150 * 1024 * 1024;

/** Uploads an in-memory file. `add` + autorename guarantees originals are never replaced. */
export async function uploadFile(path: string, contents: Buffer, options: { autorename?: boolean } = {}): Promise<DropboxEntry> {
  if (contents.length > SINGLE_UPLOAD_LIMIT) {
    throw new DropboxUnavailableError("This file is too large for a single Dropbox upload.");
  }
  const dbx = getDropboxClient();
  try {
    const response = await dbx.filesUpload({
      path,
      contents,
      mode: { ".tag": "add" } as files.WriteMode,
      autorename: options.autorename !== false,
      mute: true,
    });
    const entry = toEntry(response.result as unknown as Record<string, unknown>);
    if (!entry) throw new DropboxUnavailableError("Dropbox accepted the upload but returned no metadata.");
    invalidateMetadataCache(parentPath(entry.pathDisplay || path));
    return entry;
  } catch (error) {
    if (error instanceof DropboxUnavailableError) throw error;
    if (isConflict(error)) throw new DropboxUnavailableError("A file with that name already exists in this folder.", error);
    throw new DropboxUnavailableError(describeDropboxError(error), error);
  }
}

/** Overwrites a file only when the caller holds the current revision (conflict-safe update). */
export async function updateFile(path: string, contents: Buffer, rev: string): Promise<DropboxEntry> {
  const dbx = getDropboxClient();
  try {
    const response = await dbx.filesUpload({
      path,
      contents,
      mode: { ".tag": "update", update: rev } as files.WriteMode,
      autorename: false,
      mute: true,
    });
    const entry = toEntry(response.result as unknown as Record<string, unknown>);
    if (!entry) throw new DropboxUnavailableError("Dropbox accepted the update but returned no metadata.");
    invalidateMetadataCache(parentPath(path));
    return entry;
  } catch (error) {
    if (error instanceof DropboxUnavailableError) throw error;
    if (isConflict(error)) {
      throw new DropboxUnavailableError("This record changed in Dropbox since you opened it. Reload before saving.", error);
    }
    throw new DropboxUnavailableError(describeDropboxError(error), error);
  }
}

export async function startUploadSession(firstChunk: Buffer): Promise<string> {
  const dbx = getDropboxClient();
  const response = await dbx.filesUploadSessionStart({ contents: firstChunk, close: false });
  return response.result.session_id;
}

export async function appendUploadSession(sessionId: string, offset: number, chunk: Buffer): Promise<void> {
  const dbx = getDropboxClient();
  await dbx.filesUploadSessionAppendV2({
    cursor: { session_id: sessionId, offset },
    contents: chunk,
    close: false,
  });
}

export async function finishUploadSession(sessionId: string, offset: number, tail: Buffer, path: string): Promise<DropboxEntry> {
  const dbx = getDropboxClient();
  try {
    const response = await dbx.filesUploadSessionFinish({
      cursor: { session_id: sessionId, offset },
      commit: {
        path,
        mode: { ".tag": "add" } as files.WriteMode,
        autorename: true,
        mute: true,
      },
      contents: tail,
    });
    const entry = toEntry(response.result as unknown as Record<string, unknown>);
    if (!entry) throw new DropboxUnavailableError("Dropbox accepted the upload but returned no metadata.");
    invalidateMetadataCache(parentPath(path));
    return entry;
  } catch (error) {
    if (error instanceof DropboxUnavailableError) throw error;
    throw new DropboxUnavailableError(describeDropboxError(error), error);
  }
}

export async function downloadTextFile(path: string): Promise<string | null> {
  const dbx = getDropboxClient();
  try {
    const response = await dbx.filesDownload({ path });
    const binary = (response.result as { fileBinary?: Buffer }).fileBinary;
    if (!binary) return null;
    return Buffer.from(binary).toString("utf8");
  } catch (error) {
    if (isPathNotFound(error)) return null;
    throw new DropboxUnavailableError(describeDropboxError(error), error);
  }
}

function parentPath(path: string): string {
  const index = path.lastIndexOf("/");
  return index <= 0 ? "" : path.slice(0, index);
}

type HealthCache = { expires: number; value: DropboxHealth };
export type DropboxHealth = {
  configured: boolean;
  authenticated: boolean;
  archiveRootReachable: boolean | null;
  error?: string;
  diagnostic?: {
    stage: "oauth_refresh";
    httpStatus: number | null;
    errorCode: string;
  };
};
let healthCache: HealthCache | null = null;

/**
 * Extracts only a small allowlist of non-secret OAuth diagnostics.
 * Never return raw SDK errors, messages, response bodies, headers, or URLs:
 * they may contain credential material.
 */
function safeOAuthDiagnostic(error: unknown): NonNullable<DropboxHealth["diagnostic"]> {
  const root = (error && typeof error === "object" ? error : {}) as Record<string, unknown>;
  const response =
    root.response && typeof root.response === "object"
      ? (root.response as Record<string, unknown>)
      : {};
  const payload =
    root.error && typeof root.error === "object"
      ? (root.error as Record<string, unknown>)
      : {};
  const statusCandidate = [root.status, root.statusCode, response.status].find(
    (value) => typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599,
  );
  const rawCode = [
    root.code,
    root.error,
    payload.error,
    payload.error_summary,
    response.error,
  ].find((value) => typeof value === "string");
  const allowedCodes = new Set([
    "invalid_grant",
    "invalid_client",
    "unauthorized_client",
    "unsupported_grant_type",
    "invalid_request",
    "missing_scope",
    "access_denied",
    "rate_limit",
    "ECONNRESET",
    "ECONNREFUSED",
    "ENOTFOUND",
    "ETIMEDOUT",
    "EAI_AGAIN",
  ]);
  const candidate = typeof rawCode === "string" ? rawCode.trim() : "";
  return {
    stage: "oauth_refresh",
    httpStatus: typeof statusCandidate === "number" ? statusCandidate : null,
    errorCode: allowedCodes.has(candidate) ? candidate : "unknown",
  };
}

/**
 * Lightweight liveness probe: refresh a token, then confirm the archive root is
 * readable. Never returns a token or any credential material.
 */
export async function checkDropboxHealth(options: { force?: boolean } = {}): Promise<DropboxHealth> {
  if (!isDropboxConfigured()) {
    return { configured: false, authenticated: false, archiveRootReachable: null };
  }
  if (!options.force && healthCache && healthCache.expires > Date.now()) return healthCache.value;

  getDropboxClient();
  const auth = cachedAuth;
  let value: DropboxHealth;
  try {
    if (!auth) throw new DropboxNotConfiguredError();
    await auth.checkAndRefreshAccessToken();
    value = { configured: true, authenticated: Boolean(auth.getAccessToken()), archiveRootReachable: null };
  } catch (error) {
    const diagnostic = safeOAuthDiagnostic(error);
    // Deliberately log only the allowlisted diagnostic, never the raw exception.
    console.warn("[dropbox-health] OAuth refresh failed", diagnostic);
    value = {
      configured: true,
      authenticated: false,
      archiveRootReachable: null,
      error: "Dropbox authentication failed.",
      diagnostic,
    };
    healthCache = { expires: Date.now() + 15_000, value };
    return value;
  }

  const root = (process.env.DROPBOX_ARCHIVE_ROOT ?? "/ARKANA_CHILDHOOD_ARCHIVE").replace(/\/+$/, "") || "/";
  try {
    await getDropboxClient().filesListFolder({ path: root, limit: 1 });
    value.archiveRootReachable = true;
  } catch (error) {
    if (isPathNotFound(error)) {
      value.archiveRootReachable = false;
      value.error = "The configured archive root does not exist in Dropbox.";
    } else {
      value.archiveRootReachable = false;
      value.error = describeDropboxError(error);
    }
  }

  healthCache = { expires: Date.now() + 30_000, value };
  return value;
}
