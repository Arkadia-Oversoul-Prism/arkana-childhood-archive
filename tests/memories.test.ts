import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createMemoryRecord,
  getMemoryRecord,
  invalidateMemoryCache,
  listMemoryRecords,
  memoryPath,
  parseMemoryMarkdown,
  recordToMarkdown,
  updateMemoryRecord,
  validateMemoryInput,
  type MemoryInput,
} from "@/lib/memories";
import type { MemoryRecord } from "@/lib/shared";
import { ROOT, createFakeDropboxHarness } from "./support";

const base: MemoryInput = {
  title: "The first morning",
  date: "2024-05-01",
  dateApproximate: false,
  dateUnknown: false,
  category: "memory",
  narrative: "She woke before the light and watched the curtain move.",
  mediaPaths: [`${ROOT}/02_PHOTOGRAPHS/curtain.jpg`],
  tags: ["morning", "light"],
  contributor: "Mama",
  milestone: null,
};

describe("memory input validation", () => {
  it("accepts a complete, documented record", () => {
    const result = validateMemoryInput(base, ROOT);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.title).toBe("The first morning");
      expect(result.value.mediaPaths).toEqual([`${ROOT}/02_PHOTOGRAPHS/curtain.jpg`]);
    }
  });

  it("requires a date or an explicit unknown-date marker", () => {
    const result = validateMemoryInput({ ...base, date: null }, ROOT);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("documented date");
  });

  it("accepts an unknown date", () => {
    const result = validateMemoryInput({ ...base, date: null, dateUnknown: true }, ROOT);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.date).toBeNull();
      expect(result.value.dateUnknown).toBe(true);
    }
  });

  it("refuses a date and 'date unknown' together", () => {
    const result = validateMemoryInput({ ...base, dateUnknown: true }, ROOT);
    expect(result.ok).toBe(false);
  });

  it("rejects an impossible calendar date", () => {
    const result = validateMemoryInput({ ...base, date: "2024-02-31" }, ROOT);
    expect(result.ok).toBe(false);
  });

  it("rejects a title-less record", () => {
    const result = validateMemoryInput({ ...base, title: "   " }, ROOT);
    expect(result.ok).toBe(false);
  });

  it("rejects an unknown category", () => {
    const result = validateMemoryInput({ ...base, category: "invented" }, ROOT);
    expect(result.ok).toBe(false);
  });

  it("rejects media outside the approved folders", () => {
    const result = validateMemoryInput({ ...base, mediaPaths: ["/Somewhere/else/photo.jpg"] }, ROOT);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("approved archive media folder");
  });

  it("normalises tags and drops blanks", () => {
    const result = validateMemoryInput({ ...base, tags: [" first ", "", "  ", "second"] }, ROOT);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.tags).toEqual(["first", "second"]);
  });

  it("keeps an optional milestone", () => {
    const result = validateMemoryInput({ ...base, milestone: { stage: "First words", label: "Mama" } }, ROOT);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.milestone).toEqual({ stage: "First words", label: "Mama" });
  });
});

describe("portable markdown", () => {
  it("round-trips every field through markdown", () => {
    const record: MemoryRecord = {
      ...base,
      id: "mem_0123456789ab",
      createdAt: "2024-05-02T08:00:00.000Z",
      updatedAt: "2024-05-03T09:00:00.000Z",
      aiSuggestions: [],
    };
    const markdown = recordToMarkdown(record);
    expect(markdown).toContain("---");
    expect(markdown).toContain("# The first morning");
    expect(markdown).toContain("She woke before the light");
    const parsed = parseMemoryMarkdown(markdown);
    expect(parsed).not.toBeNull();
    expect(parsed).toMatchObject({
      id: record.id,
      title: record.title,
      date: record.date,
      category: record.category,
      contributor: record.contributor,
      tags: record.tags,
      mediaPaths: record.mediaPaths,
    });
  });

  it("reads a hand-authored markdown record", () => {
    const source = `---
id: "mem_fedcba987654"
title: "A hand-written page"
date: "2024-07-04"
category: "letter"
contributor: "Papa"
tags: ["letter"]
mediaPaths: []
---

# A hand-written page

I am writing this so she can read it one day.
`;
    const parsed = parseMemoryMarkdown(source);
    expect(parsed?.title).toBe("A hand-written page");
    expect(parsed?.category).toBe("letter");
    expect(parsed?.narrative).toContain("one day");
  });

  it("refuses markdown without a valid record id", () => {
    expect(parseMemoryMarkdown("---\nid: nope\n---\n# x\n")).toBeNull();
    expect(parseMemoryMarkdown("no front matter")).toBeNull();
  });
});

describe("memory records in Dropbox", () => {
  const harness = createFakeDropboxHarness();

  beforeEach(() => {
    harness.start();
    invalidateMemoryCache();
  });

  afterEach(() => harness.stop());

  it("creates a JSON record and a Markdown companion", async () => {
    const record = await createMemoryRecord(base);
    expect(record.id).toMatch(/^mem_[a-z0-9]{16}$/);

    const jsonPath = memoryPath(record.id, "memory", "json");
    const mdPath = memoryPath(record.id, "memory", "md");
    expect(jsonPath).toBe(`${ROOT}/05_DAILY_MEMORIES/${record.id}.json`);
    expect(harness.fake.file(jsonPath)).not.toBeNull();
    expect(harness.fake.file(mdPath)).not.toBeNull();

    const stored = JSON.parse(harness.fake.file(jsonPath)!.content!.toString("utf8"));
    expect(stored.title).toBe("The first morning");
    expect(stored.aiSuggestions).toEqual([]);
  });

  it("lists records back with their evidence", async () => {
    const created = await createMemoryRecord(base);
    invalidateMemoryCache();
    const { records } = await listMemoryRecords({ force: true });
    expect(records).toHaveLength(1);
    expect(records[0].id).toBe(created.id);
    expect(records[0].mediaPaths).toEqual([`${ROOT}/02_PHOTOGRAPHS/curtain.jpg`]);
  });

  it("stores each category in its own Dropbox folder", async () => {
    const created = await createMemoryRecord({ ...base, category: "milestone", milestone: { stage: "First steps", label: "" } });
    expect(memoryPath(created.id, "milestone", "json")).toBe(`${ROOT}/06_MILESTONES/${created.id}.json`);
    expect(harness.fake.file(`${ROOT}/06_MILESTONES/${created.id}.json`)).not.toBeNull();
    expect(harness.fake.file(`${ROOT}/05_DAILY_MEMORIES/${created.id}.json`)).toBeNull();
  });

  it("updates a record without touching unrelated files", async () => {
    const created = await createMemoryRecord(base);
    harness.fake.addFile(`${ROOT}/02_PHOTOGRAPHS/curtain.jpg`, Buffer.from("original-bytes"));
    const before = harness.fake.file(`${ROOT}/02_PHOTOGRAPHS/curtain.jpg`)!.content!.toString("utf8");
    const previousRev = harness.fake.file(memoryPath(created.id, "memory", "json"))!.rev;

    const updated = await updateMemoryRecord(created, { ...base, title: "The first morning, remembered" });
    expect(updated.title).toBe("The first morning, remembered");

    const stored = harness.fake.file(memoryPath(created.id, "memory", "json"))!;
    expect(stored.rev).not.toBe(previousRev);
    expect(JSON.parse(stored.content!.toString("utf8")).title).toBe("The first morning, remembered");
    expect(harness.fake.file(`${ROOT}/02_PHOTOGRAPHS/curtain.jpg`)!.content!.toString("utf8")).toBe(before);
  });

  it("refuses to move a record between categories", async () => {
    const created = await createMemoryRecord(base);
    await expect(updateMemoryRecord(created, { ...base, category: "letter" })).rejects.toThrow(/cannot change/);
  });

  it("retrieves a single record by id", async () => {
    const created = await createMemoryRecord(base);
    invalidateMemoryCache();
    const found = await getMemoryRecord(created.id);
    expect(found?.title).toBe(base.title);
    expect(await getMemoryRecord("mem_doesnotexist")).toBeNull();
  });
});
