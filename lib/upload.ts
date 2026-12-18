import { folderPath, type ArchiveFolderKey } from "@/lib/config";
import {
  appendUploadSession,
  finishUploadSession,
  startUploadSession,
  uploadFile,
  type DropboxEntry,
} from "@/lib/dropbox";
import {
  AUDIO_EXTENSIONS,
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  extensionOf,
  mediaKindForName,
  type MediaKind,
} from "@/lib/media";
import { sanitizeFilename } from "@/lib/paths";

/**
 * Upload rules and streaming upload.
 *
 * The browser can only name a file and choose one of three approved folders.
 * The server derives the destination path itself, so no arbitrary Dropbox path
 * is ever accepted.
 */

export type UploadFolderKey = "photographs" | "video" | "audio";

export const UPLOAD_FOLDERS: UploadFolderKey[] = ["photographs", "video", "audio"];

export type UploadRule = {
  kind: MediaKind;
  maxBytes: number;
  extensions: string[];
  label: string;
};

export const UPLOAD_RULES: Record<UploadFolderKey, UploadRule> = {
  photographs: { kind: "image", maxBytes: 50 * 1024 * 1024, extensions: IMAGE_EXTENSIONS, label: "Photograph" },
  video: { kind: "video", maxBytes: 500 * 1024 * 1024, extensions: VIDEO_EXTENSIONS, label: "Video" },
  audio: { kind: "audio", maxBytes: 200 * 1024 * 1024, extensions: AUDIO_EXTENSIONS, label: "Audio" },
};

export function isUploadFolderKey(value: unknown): value is UploadFolderKey {
  return typeof value === "string" && (UPLOAD_FOLDERS as string[]).includes(value);
}

export type UploadValidation =
  | { ok: true; folder: UploadFolderKey; filename: string; path: string; kind: MediaKind; maxBytes: number }
  | { ok: false; status: number; error: string };

export function validateUploadRequest(input: {
  folder: unknown;
  filename: unknown;
  size?: number | null;
}): UploadValidation {
  if (!isUploadFolderKey(input.folder)) {
    return { ok: false, status: 400, error: "Choose photographs, video or audio as the destination." };
  }
  if (typeof input.filename !== "string") {
    return { ok: false, status: 400, error: "A filename is required." };
  }
  const filename = sanitizeFilename(input.filename);
  if (!filename) {
    return { ok: false, status: 400, error: "That filename is not valid." };
  }

  const rule = UPLOAD_RULES[input.folder];
  const extension = extensionOf(filename);
  if (!extension || !rule.extensions.includes(extension)) {
    return {
      ok: false,
      status: 415,
      error: `${rule.label} uploads must be one of: ${rule.extensions.join(", ")}.`,
    };
  }
  const kind = mediaKindForName(filename);
  if (kind !== rule.kind) {
    return { ok: false, status: 415, error: `That file does not belong in the ${rule.label.toLowerCase()} folder.` };
  }
  if (typeof input.size === "number" && input.size > rule.maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `That file is larger than the ${Math.round(rule.maxBytes / (1024 * 1024))} MB limit.`,
    };
  }

  const folderKey = input.folder as ArchiveFolderKey;
  return {
    ok: true,
    folder: input.folder,
    filename,
    path: `${folderPath(folderKey)}/${filename}`,
    kind: rule.kind,
    maxBytes: rule.maxBytes,
  };
}

export class UploadError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** Reads just enough bytes to recognise a container, then discards them. */
export function sniffBinaryKind(head: Buffer): MediaKind | "unknown" {
  const ascii = (start: number, end: number) => head.subarray(start, end).toString("latin1");

  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image";
  if (head.length >= 8 && head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image";
  if (head.length >= 6 && (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")) return "image";
  if (head.length >= 4 && (ascii(0, 4) === "II*\u0000" || ascii(0, 4) === "MM\u0000*")) return "image";
  if (head.length >= 12 && ascii(0, 4) === "RIFF") {
    const form = ascii(8, 12);
    if (form === "WEBP") return "image";
    if (form === "WAVE") return "audio";
    if (form === "AVI ") return "video";
  }
  if (head.length >= 12 && ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1", "avif"].includes(brand)) return "image";
    if (brand.startsWith("M4A") || brand.startsWith("M4B")) return "audio";
    return "video";
  }
  if (head.length >= 4 && head.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "video";
  if (head.length >= 4 && ascii(0, 4) === "OggS") return "audio";
  if (head.length >= 4 && ascii(0, 4) === "fLaC") return "audio";
  if (head.length >= 3 && ascii(0, 3) === "ID3") return "audio";
  if (head.length >= 2 && head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return "audio";
  return "unknown";
}

/**
 * Containers overlap (an .m4a and an .mp4 share `ftyp`), so only reject a
 * confident mismatch. Unknown bytes are allowed and rely on the extension.
 */
export function isKindCompatible(sniffed: MediaKind | "unknown", expected: MediaKind): boolean {
  if (sniffed === "unknown") return true;
  if (sniffed === expected) return true;
  if (expected === "audio" && sniffed === "video") return true;
  if (expected === "video" && sniffed === "audio") return true;
  return false;
}

const CHUNK_BYTES = 8 * 1024 * 1024;

export type StreamUploadOptions = {
  body: ReadableStream<Uint8Array> | null;
  targetPath: string;
  maxBytes: number;
  expectedKind: MediaKind;
};

/**
 * Streams the request body straight into Dropbox. Memory stays bounded to about
 * one 8 MiB chunk, so large videos never have to fit in the process heap.
 */
export async function uploadStreamToDropbox(options: StreamUploadOptions): Promise<DropboxEntry> {
  const reader = options.body?.getReader();
  if (!reader) throw new UploadError("No file content was received.", 400);

  let buffered = Buffer.alloc(0);
  let head = Buffer.alloc(0);
  let total = 0;
  let sessionId: string | null = null;
  let offset = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      total += chunk.length;
      if (total > options.maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new UploadError(
          `That file is larger than the ${Math.round(options.maxBytes / (1024 * 1024))} MB limit.`,
          413,
        );
      }
      if (head.length < 64) {
        head = Buffer.concat([head, chunk.subarray(0, 64 - head.length)]);
      }
      buffered = buffered.length === 0 ? chunk : Buffer.concat([buffered, chunk]);

      while (buffered.length > CHUNK_BYTES) {
        const piece = buffered.subarray(0, CHUNK_BYTES);
        buffered = buffered.subarray(CHUNK_BYTES);
        if (!sessionId) {
          sessionId = await startUploadSession(piece);
          offset = piece.length;
        } else {
          await appendUploadSession(sessionId, offset, piece);
          offset += piece.length;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (total === 0) throw new UploadError("The file is empty.", 400);

  const sniffed = sniffBinaryKind(head);
  if (!isKindCompatible(sniffed, options.expectedKind)) {
    throw new UploadError(
      `The file contents do not look like a${options.expectedKind === "image" ? "n image" : ` ${options.expectedKind} file`}.`,
      415,
    );
  }

  if (!sessionId) {
    return uploadFile(options.targetPath, buffered);
  }
  return finishUploadSession(sessionId, offset, buffered, options.targetPath);
}
