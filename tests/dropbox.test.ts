import { DropboxResponseError } from "dropbox";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listArchiveMedia, temporaryLinkForMediaPath } from "@/lib/archive";
import {
  checkDropboxHealth,
  downloadTextFile,
  getTemporaryLink,
  isPathNotFound,
  listFolder,
  resetDropboxClient,
  uploadFile,
} from "@/lib/dropbox";
import { UploadError, uploadStreamToDropbox } from "@/lib/upload";
import { ROOT, sampleJpeg, streamOf, createFakeDropboxHarness } from "./support";

const PHOTOS = `${ROOT}/02_PHOTOGRAPHS`;
const VIDEOS = `${ROOT}/03_VIDEO`;
const AUDIO = `${ROOT}/04_AUDIO`;

const harness = createFakeDropboxHarness();

beforeEach(() => harness.start());
afterEach(() => harness.stop());

describe("Dropbox authentication", () => {
  it("exchanges the refresh token once and reuses the access token", async () => {
    harness.fake.addFile(`${PHOTOS}/a.jpg`, sampleJpeg());
    await listFolder(PHOTOS, { useCache: false });
    await listFolder(PHOTOS, { useCache: false });
    const tokenCalls = harness.fake.calls.filter((call) => call.method === "oauth2/token");
    expect(tokenCalls).toHaveLength(1);
    expect(tokenCalls[0].contentType).toBe("application/x-www-form-urlencoded");
  });

  it("reports a healthy, authenticated, reachable archive", async () => {
    const health = await checkDropboxHealth({ force: true });
    expect(health.configured).toBe(true);
    expect(health.authenticated).toBe(true);
    expect(health.archiveRootReachable).toBe(true);
    expect(health.error).toBeUndefined();
  });

  it("reports authentication failure without throwing or leaking secrets", async () => {
    harness.fake.forceAuthFailure(true);
    resetDropboxClient();
    const health = await checkDropboxHealth({ force: true });
    expect(health.configured).toBe(true);
    expect(health.authenticated).toBe(false);
    expect(JSON.stringify(health)).not.toContain("test-secret");
    expect(JSON.stringify(health)).not.toContain("fake-access-token");
  });

  it("reports an unreachable archive root", async () => {
    harness.fake.nodes.delete(ROOT.toLowerCase());
    const health = await checkDropboxHealth({ force: true });
    expect(health.authenticated).toBe(true);
    expect(health.archiveRootReachable).toBe(false);
  });
});

describe("Dropbox listing", () => {
  it("follows pagination until the folder is exhausted", async () => {
    for (let index = 0; index < 5; index += 1) {
      harness.fake.addFile(`${PHOTOS}/p${index}.jpg`, sampleJpeg());
    }
    const entries = await listFolder(PHOTOS, { useCache: false });
    expect(entries).toHaveLength(5);
    expect(harness.fake.calls.filter((call) => call.method === "files/list_folder")).toHaveLength(1);
    expect(
      harness.fake.calls.filter((call) => call.method === "files/list_folder/continue").length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("treats a missing folder as empty rather than an error", async () => {
    const entries = await listFolder(`${ROOT}/99_NOT_THERE`, { useCache: false });
    expect(entries).toEqual([]);
  });

  it("builds the media library from the three media folders only", async () => {
    harness.fake.addFile(`${PHOTOS}/a.jpg`, sampleJpeg(), "2024-01-01T00:00:00Z");
    harness.fake.addFile(`${VIDEOS}/b.mp4`, Buffer.from([0, 0, 0, 0x18]), "2024-02-01T00:00:00Z");
    harness.fake.addFile(`${AUDIO}/c.m4a`, Buffer.from("ID3\u0004", "latin1"), "2024-03-01T00:00:00Z");
    harness.fake.addFile(`${PHOTOS}/archive.zip`, Buffer.from("zip"));

    const listing = await listArchiveMedia();
    expect(listing.items.map((item) => item.name).sort()).toEqual(["a.jpg", "b.mp4", "c.m4a"]);
    expect(listing.folders.every((folder) => folder.error === null)).toBe(true);
    expect(listing.root).toBe(ROOT);
  });
});

describe("temporary viewing links", () => {
  it("mints a link for an approved media file", async () => {
    harness.fake.addFile(`${PHOTOS}/a.jpg`, sampleJpeg());
    const link = await getTemporaryLink(`${PHOTOS}/a.jpg`);
    expect(link).toMatch(/^https:\/\/fake\.dropbox\.test\/tmp\//);
  });

  it("fails cleanly for a file that is gone", async () => {
    await expect(getTemporaryLink(`${PHOTOS}/gone.jpg`)).rejects.toThrow(/no longer in the archive/);
  });

  it("refuses browser-supplied paths outside the approved media folders", async () => {
    await expect(temporaryLinkForMediaPath("/etc/passwd.jpg")).rejects.toThrow(/approved media folder/);
    await expect(temporaryLinkForMediaPath(`${ROOT}/05_DAILY_MEMORIES/x.jpg`)).rejects.toThrow(/approved media folder/);
    await expect(temporaryLinkForMediaPath(`${PHOTOS}/nested/a.jpg`)).rejects.toThrow(/approved media folder/);
  });
});

describe("Dropbox writes", () => {
  it("never overwrites an existing file: Dropbox autorenames instead", async () => {
    const first = await uploadFile(`${PHOTOS}/one.jpg`, sampleJpeg());
    const second = await uploadFile(`${PHOTOS}/one.jpg`, sampleJpeg());
    expect(first.name).toBe("one.jpg");
    expect(second.name).toBe("one (1).jpg");
    expect(harness.fake.listPaths()).toEqual([`${PHOTOS}/one (1).jpg`, `${PHOTOS}/one.jpg`]);
  });

  it("reads text files back and returns null when absent", async () => {
    harness.fake.addFile(`${ROOT}/05_DAILY_MEMORIES/x.json`, Buffer.from('{"a":1}'));
    expect(await downloadTextFile(`${ROOT}/05_DAILY_MEMORIES/x.json`)).toBe('{"a":1}');
    expect(await downloadTextFile(`${ROOT}/05_DAILY_MEMORIES/missing.json`)).toBeNull();
  });

  it("classifies a structured path/not_found error", () => {
    const error = new DropboxResponseError(409, {}, { error_summary: "path/not_found/.." });
    expect(isPathNotFound(error)).toBe(true);
    expect(isPathNotFound(new DropboxResponseError(409, {}, { error_summary: "path/conflict/file/.." }))).toBe(false);
  });
});

describe("streaming uploads", () => {
  it("uses a single call for a small file", async () => {
    const bytes = sampleJpeg();
    const entry = await uploadStreamToDropbox({
      body: streamOf(bytes, 4),
      targetPath: `${PHOTOS}/small.jpg`,
      maxBytes: 50 * 1024 * 1024,
      expectedKind: "image",
    });
    expect(entry.name).toBe("small.jpg");
    expect(harness.fake.file(`${PHOTOS}/small.jpg`)!.content!.length).toBe(bytes.length);
    expect(harness.fake.calls.some((call) => call.method === "files/upload")).toBe(true);
    expect(harness.fake.calls.some((call) => call.method === "files/upload_session/start")).toBe(false);
  });

  it("streams a large file through an upload session", async () => {
    const bytes = Buffer.alloc(9 * 1024 * 1024 + 17, 7);
    const entry = await uploadStreamToDropbox({
      body: streamOf(bytes, 512 * 1024),
      targetPath: `${VIDEOS}/big.mp4`,
      maxBytes: 500 * 1024 * 1024,
      expectedKind: "video",
    });
    expect(entry.name).toBe("big.mp4");
    const stored = harness.fake.file(`${VIDEOS}/big.mp4`)!;
    expect(stored.content!.length).toBe(bytes.length);
    expect(harness.fake.calls.some((call) => call.method === "files/upload_session/start")).toBe(true);
    expect(harness.fake.calls.some((call) => call.method === "files/upload_session/finish")).toBe(true);
  });

  it("stops a file that exceeds the limit", async () => {
    await expect(
      uploadStreamToDropbox({
        body: streamOf(Buffer.alloc(4096, 1), 1024),
        targetPath: `${PHOTOS}/too-big.jpg`,
        maxBytes: 1024,
        expectedKind: "image",
      }),
    ).rejects.toBeInstanceOf(UploadError);
  });

  it("rejects bytes that clearly do not match the folder", async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    await expect(
      uploadStreamToDropbox({
        body: streamOf(png),
        targetPath: `${VIDEOS}/not-a-video.mp4`,
        maxBytes: 10 * 1024 * 1024,
        expectedKind: "video",
      }),
    ).rejects.toMatchObject({ status: 415 });
  });
});
