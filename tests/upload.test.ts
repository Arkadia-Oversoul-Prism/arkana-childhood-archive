import { describe, expect, it } from "vitest";
import { isKindCompatible, sniffBinaryKind, validateUploadRequest } from "@/lib/upload";

describe("upload request validation", () => {
  it("accepts a photograph into the photographs folder", () => {
    const result = validateUploadRequest({ folder: "photographs", filename: "first-day.jpg", size: 1024 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.path).toBe("/ARKANA_CHILDHOOD_ARCHIVE/02_PHOTOGRAPHS/first-day.jpg");
      expect(result.kind).toBe("image");
    }
  });

  it("accepts video and audio into their own folders", () => {
    expect(validateUploadRequest({ folder: "video", filename: "steps.mp4" }).ok).toBe(true);
    expect(validateUploadRequest({ folder: "audio", filename: "laugh.m4a" }).ok).toBe(true);
  });

  it("rejects an audio file sent to photographs", () => {
    const result = validateUploadRequest({ folder: "photographs", filename: "song.mp3" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(415);
  });

  it("rejects an unsupported extension", () => {
    const result = validateUploadRequest({ folder: "photographs", filename: "payload.exe" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(415);
  });

  it("rejects an oversized file", () => {
    const result = validateUploadRequest({ folder: "photographs", filename: "huge.jpg", size: 51 * 1024 * 1024 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(413);
  });

  it("rejects an unknown destination folder", () => {
    const result = validateUploadRequest({ folder: "05_DAILY_MEMORIES", filename: "note.json" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(400);
  });

  it("rejects a missing filename", () => {
    expect(validateUploadRequest({ folder: "photographs", filename: undefined }).ok).toBe(false);
  });

  it("never lets a browser choose the destination path", () => {
    const result = validateUploadRequest({
      folder: "photographs",
      filename: "../../../05_DAILY_MEMORIES/injected.jpg",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.path).toBe("/ARKANA_CHILDHOOD_ARCHIVE/02_PHOTOGRAPHS/injected.jpg");
      expect(result.path).not.toContain("..");
    }
  });
});

describe("binary sniffing", () => {
  it("recognises common containers", () => {
    expect(sniffBinaryKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image");
    expect(
      sniffBinaryKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe("image");
    expect(sniffBinaryKind(Buffer.from("GIF89a....", "latin1"))).toBe("image");

    const wav = Buffer.concat([
      Buffer.from("RIFF", "latin1"),
      Buffer.from([0, 0, 0, 0]),
      Buffer.from("WAVE", "latin1"),
    ]);
    expect(sniffBinaryKind(wav)).toBe("audio");

    const mp4 = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from("ftypisom", "latin1"),
    ]);
    expect(sniffBinaryKind(mp4)).toBe("video");

    expect(sniffBinaryKind(Buffer.from("ID3\u0004", "latin1"))).toBe("audio");
    expect(sniffBinaryKind(Buffer.from("fLaC....", "latin1"))).toBe("audio");
  });

  it("returns unknown for unrecognised bytes", () => {
    expect(sniffBinaryKind(Buffer.from("not a media file at all"))).toBe("unknown");
    expect(sniffBinaryKind(Buffer.alloc(0))).toBe("unknown");
  });

  it("rejects a confident mismatch but tolerates overlapping containers", () => {
    expect(isKindCompatible("unknown", "image")).toBe(true);
    expect(isKindCompatible("image", "image")).toBe(true);
    expect(isKindCompatible("image", "video")).toBe(false);
    expect(isKindCompatible("image", "audio")).toBe(false);
    expect(isKindCompatible("audio", "video")).toBe(true);
    expect(isKindCompatible("video", "audio")).toBe(true);
  });
});
