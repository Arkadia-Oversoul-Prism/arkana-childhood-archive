import { describe, expect, it } from "vitest";
import { DEFAULT_ARCHIVE_ROOT, normalizeArchiveRoot } from "@/lib/config";
import {
  folderKeyForPath,
  isApprovedMediaPath,
  isApprovedRecordPath,
  isInsideRoot,
  normalizeDropboxPath,
  sanitizeFilename,
} from "@/lib/paths";

const ROOT = "/ARKANA_CHILDHOOD_ARCHIVE";

describe("archive root normalisation", () => {
  it("defaults when unset", () => {
    expect(normalizeArchiveRoot(undefined)).toBe(DEFAULT_ARCHIVE_ROOT);
    expect(normalizeArchiveRoot("   ")).toBe(DEFAULT_ARCHIVE_ROOT);
  });

  it("adds a leading slash and strips trailing slashes", () => {
    expect(normalizeArchiveRoot("ARKANA_CHILDHOOD_ARCHIVE/")).toBe("/ARKANA_CHILDHOOD_ARCHIVE");
    expect(normalizeArchiveRoot("//ARKANA_CHILDHOOD_ARCHIVE//")).toBe("/ARKANA_CHILDHOOD_ARCHIVE");
  });

  it("collapses duplicate slashes in a path", () => {
    expect(normalizeDropboxPath("//a///b//")).toBe("/a/b");
  });
});

describe("approved archive paths", () => {
  it("accepts a file directly inside a media folder", () => {
    expect(isApprovedMediaPath(`${ROOT}/02_PHOTOGRAPHS/first.jpg`, ROOT)).toBe(true);
    expect(isApprovedMediaPath(`${ROOT}/03_VIDEO/first.mp4`, ROOT)).toBe(true);
    expect(isApprovedMediaPath(`${ROOT}/04_AUDIO/first.m4a`, ROOT)).toBe(true);
  });

  it("is case-insensitive, like Dropbox", () => {
    expect(isApprovedMediaPath("/arkana_childhood_archive/02_photographs/First.JPG", ROOT)).toBe(true);
  });

  it("rejects nested files", () => {
    expect(isApprovedMediaPath(`${ROOT}/02_PHOTOGRAPHS/2024/first.jpg`, ROOT)).toBe(false);
  });

  it("rejects files outside the root", () => {
    expect(isApprovedMediaPath("/Other/02_PHOTOGRAPHS/first.jpg", ROOT)).toBe(false);
    expect(isApprovedMediaPath("/ARKANA_CHILDHOOD_ARCHIVE_EVIL/02_PHOTOGRAPHS/first.jpg", ROOT)).toBe(false);
  });

  it("rejects record folders for media links", () => {
    expect(isApprovedMediaPath(`${ROOT}/05_DAILY_MEMORIES/note.json`, ROOT)).toBe(false);
  });

  it("accepts record folders only for records", () => {
    expect(isApprovedRecordPath(`${ROOT}/05_DAILY_MEMORIES/mem_abc.json`, ROOT)).toBe(true);
    expect(isApprovedRecordPath(`${ROOT}/09_ARKANA_CONTRIBUTIONS/mem_abc.md`, ROOT)).toBe(true);
    expect(isApprovedRecordPath(`${ROOT}/02_PHOTOGRAPHS/mem_abc.json`, ROOT)).toBe(false);
  });

  it("identifies the folder key", () => {
    expect(folderKeyForPath(`${ROOT}/07_FAMILY/portrait.jpg`, ROOT)).toBe("family");
    expect(folderKeyForPath(`${ROOT}/99_UNKNOWN/x.jpg`, ROOT)).toBeNull();
    expect(folderKeyForPath(ROOT, ROOT)).toBeNull();
  });

  it("guards the root boundary", () => {
    expect(isInsideRoot(`${ROOT}/02_PHOTOGRAPHS/a.jpg`, ROOT)).toBe(true);
    expect(isInsideRoot(ROOT, ROOT)).toBe(true);
    expect(isInsideRoot("/ARKANA_CHILDHOOD_ARCHIVE2/a.jpg", ROOT)).toBe(false);
    expect(isInsideRoot("/elsewhere/a.jpg", ROOT)).toBe(false);
  });
});

describe("filename sanitisation", () => {
  it("keeps an ordinary name unchanged", () => {
    expect(sanitizeFilename("first steps.jpg")).toBe("first steps.jpg");
  });

  it("strips directory traversal", () => {
    expect(sanitizeFilename("../../etc/passwd.jpg")).toBe("passwd.jpg");
    expect(sanitizeFilename("..\\..\\windows\\system32\\evil.jpg")).toBe("evil.jpg");
    expect(sanitizeFilename("/absolute/path/photo.png")).toBe("photo.png");
  });

  it("removes control characters", () => {
    expect(sanitizeFilename("bad\u0000name\u001f.jpg")).toBe("badname.jpg");
  });

  it("rejects empty, dot-only and oversized names", () => {
    expect(sanitizeFilename("")).toBeNull();
    expect(sanitizeFilename("   ")).toBeNull();
    expect(sanitizeFilename("..")).toBeNull();
    expect(sanitizeFilename(".")).toBeNull();
    expect(sanitizeFilename("a".repeat(260))).toBeNull();
  });

  it("preserves unicode names", () => {
    expect(sanitizeFilename("première dent — Élodie.jpg")).toBe("première dent — Élodie.jpg");
  });
});
