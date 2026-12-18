import { describe, expect, it } from "vitest";
import type { DropboxEntry } from "@/lib/dropbox";
import {
  countByKind,
  extensionOf,
  filterAndSortMedia,
  mediaKindForName,
  toMediaItem,
} from "@/lib/media";
import { formatBytes } from "@/lib/shared";
import type { MediaItem } from "@/lib/shared";

function entry(name: string, overrides: Partial<DropboxEntry> = {}): DropboxEntry {
  return {
    tag: "file",
    name,
    pathLower: `/arkana/02_photographs/${name.toLowerCase()}`,
    pathDisplay: `/ARKANA/02_PHOTOGRAPHS/${name}`,
    size: 1024,
    serverModified: "2024-05-01T10:00:00Z",
    ...overrides,
  };
}

function item(name: string, kind: MediaItem["kind"], modified: string | null, size: number | null = 100): MediaItem {
  return {
    id: name,
    name,
    path: `/ARKANA/02_PHOTOGRAPHS/${name}`,
    pathDisplay: `/ARKANA/02_PHOTOGRAPHS/${name}`,
    kind,
    folder: "photographs",
    extension: extensionOf(name),
    size,
    modified,
    clientModified: null,
  };
}

describe("media classification", () => {
  it("recognises images, video, audio and documents", () => {
    expect(mediaKindForName("a.jpg")).toBe("image");
    expect(mediaKindForName("a.HEIC")).toBe("image");
    expect(mediaKindForName("a.mov")).toBe("video");
    expect(mediaKindForName("a.webm")).toBe("video");
    expect(mediaKindForName("a.m4a")).toBe("audio");
    expect(mediaKindForName("a.flac")).toBe("audio");
    expect(mediaKindForName("a.pdf")).toBe("document");
    expect(mediaKindForName("a.zip")).toBeNull();
    expect(mediaKindForName("noextension")).toBeNull();
  });

  it("extracts extensions safely", () => {
    expect(extensionOf("archive.tar.gz")).toBe("gz");
    expect(extensionOf(".hidden")).toBe("");
    expect(extensionOf("trailing.")).toBe("");
    expect(extensionOf("plain")).toBe("");
  });

  it("builds a media item and rejects non-files", () => {
    expect(toMediaItem(entry("first.jpg"), "photographs")?.kind).toBe("image");
    expect(toMediaItem(entry("x.zip"), "photographs")).toBeNull();
    expect(toMediaItem(entry("x.jpg", { tag: "folder" }), "photographs")).toBeNull();
  });
});

describe("filtering and sorting", () => {
  const items: MediaItem[] = [
    item("b.jpg", "image", "2024-03-01T00:00:00Z"),
    item("a.jpg", "image", "2024-01-01T00:00:00Z"),
    item("c.mp4", "video", "2024-02-01T00:00:00Z"),
    item("d.mp3", "audio", "2024-04-01T00:00:00Z"),
  ];

  it("filters by kind", () => {
    expect(filterAndSortMedia(items, { kind: "video" }).map((i) => i.name)).toEqual(["c.mp4"]);
    expect(filterAndSortMedia(items, { kind: "all" })).toHaveLength(4);
  });

  it("filters by filename, case-insensitively", () => {
    expect(filterAndSortMedia(items, { query: "A.J" }).map((i) => i.name)).toEqual(["a.jpg"]);
    expect(filterAndSortMedia(items, { query: "zzz" })).toHaveLength(0);
  });

  it("sorts by date and name", () => {
    expect(filterAndSortMedia(items, { sort: "date_desc" }).map((i) => i.name)).toEqual([
      "d.mp3",
      "b.jpg",
      "c.mp4",
      "a.jpg",
    ]);
    expect(filterAndSortMedia(items, { sort: "date_asc" }).map((i) => i.name)).toEqual([
      "a.jpg",
      "c.mp4",
      "b.jpg",
      "d.mp3",
    ]);
    expect(filterAndSortMedia(items, { sort: "name_asc" }).map((i) => i.name)).toEqual([
      "a.jpg",
      "b.jpg",
      "c.mp4",
      "d.mp3",
    ]);
    expect(filterAndSortMedia(items, { sort: "name_desc" }).map((i) => i.name)).toEqual([
      "d.mp3",
      "c.mp4",
      "b.jpg",
      "a.jpg",
    ]);
  });

  it("counts by kind", () => {
    expect(countByKind(items)).toEqual({ all: 4, image: 2, video: 1, audio: 1, document: 0 });
  });

  it("formats sizes", () => {
    expect(formatBytes(null)).toBe("");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});
