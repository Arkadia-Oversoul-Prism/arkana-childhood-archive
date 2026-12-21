import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listArchiveMedia, listArchiveOverview, listLetters } from "@/lib/archive";
import { getFolderPresence, getThumbnail } from "@/lib/dropbox";
import { createMemoryRecord, invalidateMemoryCache } from "@/lib/memories";
import {
  contributorBreakdown,
  isIsoDate,
  mediaDate,
  mediaKindFromName,
  thumbnailSrc,
  type MemoryRecord,
} from "@/lib/shared";
import { ROOT, createFakeDropboxHarness, sampleJpeg } from "./support";

const PHOTOS = `${ROOT}/02_PHOTOGRAPHS`;
const VIDEOS = `${ROOT}/03_VIDEO`;
const LETTERS = `${ROOT}/08_LETTERS`;

function record(overrides: Partial<MemoryRecord>): MemoryRecord {
  return {
    id: "mem_abcdef123456",
    title: "A day",
    date: "2024-05-01",
    dateApproximate: false,
    dateUnknown: false,
    category: "memory",
    narrative: "",
    mediaPaths: [],
    tags: [],
    contributor: "",
    createdAt: "2024-05-02T00:00:00Z",
    updatedAt: "2024-05-02T00:00:00Z",
    milestone: null,
    aiSuggestions: [],
    ...overrides,
  };
}

describe("documented media dates", () => {
  it("accepts only real calendar dates", () => {
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2024-02-30")).toBe(false);
    expect(isIsoDate("2024-13-01")).toBe(false);
    expect(isIsoDate("not-a-date")).toBe(false);
  });

  it("prefers a date written into the filename", () => {
    const item = {
      id: "a",
      name: "2024-05-02-first-smile.jpg",
      path: PHOTOS,
      pathDisplay: PHOTOS,
      kind: "image" as const,
      folder: "photographs",
      extension: "jpg",
      size: 1,
      modified: "2025-01-01T00:00:00Z",
      clientModified: null,
    };
    expect(mediaDate(item)).toBe("2024-05-02");
  });

  it("falls back to the file's own modification date", () => {
    const item = {
      id: "b",
      name: "first-smile.jpg",
      path: PHOTOS,
      pathDisplay: PHOTOS,
      kind: "image" as const,
      folder: "photographs",
      extension: "jpg",
      size: 1,
      modified: "2024-07-04T10:00:00Z",
      clientModified: null,
    };
    expect(mediaDate(item)).toBe("2024-07-04");
  });

  it("classifies media from a filename on the client side", () => {
    expect(mediaKindFromName("a.HEIC")).toBe("image");
    expect(mediaKindFromName("a.m4a")).toBe("audio");
    expect(mediaKindFromName("a.zip")).toBeNull();
  });

  it("builds a private same-origin thumbnail URL", () => {
    expect(thumbnailSrc(PHOTOS, "w256h256")).toBe(
      `/api/media/thumbnail?path=${encodeURIComponent(PHOTOS)}&size=w256h256`,
    );
  });
});

describe("contributor aggregation", () => {
  it("counts only documented contributors and leaves the rest unassigned", () => {
    const breakdown = contributorBreakdown([
      record({ id: "mem_aaaaaaaaaaaa", contributor: "Mama", category: "memory", mediaPaths: [PHOTOS] }),
      record({ id: "mem_bbbbbbbbbbbb", contributor: "Mama", category: "milestone" }),
      record({ id: "mem_cccccccccccc", contributor: "Papa", category: "letter" }),
      record({ id: "mem_dddddddddddd", contributor: "" }),
    ]);
    expect(breakdown.unrecorded).toBe(1);
    expect(breakdown.contributors.map((person) => person.name)).toEqual(["Mama", "Papa"]);
    expect(breakdown.contributors[0]).toMatchObject({ total: 2, memory: 1, milestone: 1, media: 1 });
  });
});

describe("archive health", () => {
  const harness = createFakeDropboxHarness();

  beforeEach(() => {
    harness.start();
    invalidateMemoryCache();
  });

  afterEach(() => harness.stop());

  it("distinguishes an empty folder from a missing one", async () => {
    harness.fake.addFile(`${PHOTOS}/a.jpg`, sampleJpeg());
    harness.fake.nodes.delete(VIDEOS.toLowerCase());

    const listing = await listArchiveMedia();
    const photographs = listing.folders.find((folder) => folder.key === "photographs");
    const video = listing.folders.find((folder) => folder.key === "video");
    const audio = listing.folders.find((folder) => folder.key === "audio");

    expect(photographs?.status).toBe("ok");
    expect(video?.status).toBe("missing");
    expect(audio?.status).toBe("empty");
  });

  it("reports folder presence honestly", async () => {
    expect(await getFolderPresence(PHOTOS)).toBe("present");
    expect(await getFolderPresence(`${ROOT}/99_NOT_THERE`)).toBe("missing");
  });

  it("counts files and portable records across all nine folders", async () => {
    harness.fake.addFile(`${PHOTOS}/a.jpg`, sampleJpeg());
    harness.fake.addFile(`${LETTERS}/mem_0123456789ab.json`, Buffer.from("{}"));
    harness.fake.addFile(`${LETTERS}/mem_0123456789ab.md`, Buffer.from("# Letter"));

    const overview = await listArchiveOverview();
    expect(overview.configured).toBe(true);
    expect(overview.mediaCounts.image).toBe(1);
    expect(overview.recordCount).toBe(1);
    expect(overview.folders).toHaveLength(9);
    expect(overview.folders.find((folder) => folder.key === "letters")?.count).toBe(2);
    expect(overview.recent.length).toBeGreaterThan(0);
  });
});

describe("Dropbox thumbnails", () => {
  const harness = createFakeDropboxHarness();

  beforeEach(() => {
    harness.start();
  });

  afterEach(() => harness.stop());

  it("returns Dropbox-rendered thumbnail bytes and caches them privately", async () => {
    harness.fake.addFile(`${PHOTOS}/a.jpg`, sampleJpeg());
    const first = await getThumbnail(`${PHOTOS}/a.jpg`, "w256h256");
    expect(first).not.toBeNull();
    expect(first?.data.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));

    await getThumbnail(`${PHOTOS}/a.jpg`, "w256h256");
    expect(harness.fake.calls.filter((call) => call.method === "files/get_thumbnail_v2")).toHaveLength(1);
  });

  it("returns null for a file that is not there", async () => {
    expect(await getThumbnail(`${PHOTOS}/gone.jpg`)).toBeNull();
  });
});

describe("letters", () => {
  const harness = createFakeDropboxHarness();

  beforeEach(() => {
    harness.start();
    invalidateMemoryCache();
  });

  afterEach(() => harness.stop());

  it("reads text letters without moving or changing them", async () => {
    harness.fake.addFile(`${LETTERS}/2024-09-01-to-arkana.txt`, Buffer.from("A letter kept for later."));

    const bundle = await listLetters();
    expect(bundle.files).toHaveLength(1);
    expect(bundle.files[0].text).toBe("A letter kept for later.");
    expect(harness.fake.file(`${LETTERS}/2024-09-01-to-arkana.txt`)?.content?.toString("utf8")).toBe(
      "A letter kept for later.",
    );
  });

  it("collects letter-category records alongside raw files", async () => {
    const created = await createMemoryRecord({
      title: "For her eighteenth birthday",
      date: "2024-09-01",
      dateApproximate: false,
      dateUnknown: false,
      category: "letter",
      narrative: "Read this when you are older.",
      mediaPaths: [],
      tags: ["letter"],
      contributor: "Papa",
      milestone: null,
    });

    const bundle = await listLetters();
    expect(bundle.records.map((item) => item.id)).toContain(created.id);
    expect(harness.fake.file(`${LETTERS}/${created.id}.json`)).not.toBeNull();
    expect(harness.fake.file(`${LETTERS}/${created.id}.md`)).not.toBeNull();
  });
});
