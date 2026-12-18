import { describe, expect, it } from "vitest";
import type { MemoryRecord } from "@/lib/shared";
import { ageAt, buildTimeline, formatLongDate, toTimelineEntry } from "@/lib/timeline";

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

describe("age at event", () => {
  it("computes whole years and months", () => {
    const age = ageAt("2024-03-20", "2023-01-15");
    expect(age).toMatchObject({ years: 1, months: 2, days: 5, beforeBirth: false });
    expect(age?.label).toBe("1 year, 2 months");
  });

  it("reports the exact birth day as newborn", () => {
    expect(ageAt("2023-01-15", "2023-01-15")?.label).toBe("newborn");
  });

  it("counts days for an infant", () => {
    expect(ageAt("2023-01-20", "2023-01-15")?.label).toBe("5 days");
  });

  it("handles month-end boundaries without negative days", () => {
    const age = ageAt("2023-03-01", "2023-01-31");
    expect(age?.days).toBeGreaterThanOrEqual(0);
    expect(age?.label).toBe("1 month, 1 day");
  });

  it("handles leap days", () => {
    expect(ageAt("2024-02-29", "2024-02-28")?.label).toBe("1 day");
  });

  it("flags dates before birth instead of inventing an age", () => {
    const age = ageAt("2022-12-01", "2023-01-15");
    expect(age?.beforeBirth).toBe(true);
    expect(age?.label).toBe("before birth");
  });

  it("returns null for invalid dates", () => {
    expect(ageAt("not-a-date", "2023-01-15")).toBeNull();
    expect(ageAt("2023-13-01", "2023-01-15")).toBeNull();
  });
});

describe("timeline building", () => {
  it("formats a long date", () => {
    expect(formatLongDate("2024-05-09")).toBe("9 May 2024");
  });

  it("orders dated entries and separates undated ones", () => {
    const timeline = buildTimeline(
      [
        record({ id: "mem_bbbbbb111111", title: "Later", date: "2024-06-01" }),
        record({ id: "mem_aaaaaa111111", title: "Earlier", date: "2024-01-01" }),
        record({ id: "mem_cccccc111111", title: "Unknown", date: null, dateUnknown: true }),
      ],
      "2023-01-15",
    );
    expect(timeline.entries.map((entry) => entry.title)).toEqual(["Earlier", "Later"]);
    expect(timeline.undated.map((entry) => entry.title)).toEqual(["Unknown"]);
    expect(timeline.years[0].key).toBe("2024");
    expect(timeline.years[0].months[0].label).toBe("January 2024");
  });

  it("computes ages only when a birth date is documented", () => {
    const withBirth = buildTimeline([record({ date: "2024-01-15" })], "2023-01-15");
    expect(withBirth.entries[0].ageLabel).toBe("1 year");
    const withoutBirth = buildTimeline([record({ date: "2024-01-15" })], null);
    expect(withoutBirth.entries[0].ageLabel).toBeNull();
    expect(withoutBirth.birthDate).toBeNull();
  });

  it("collects milestones and uncertainty counts", () => {
    const timeline = buildTimeline(
      [
        record({ id: "mem_aaaaaaaaaaaa", category: "milestone", date: "2024-01-01" }),
        record({ id: "mem_bbbbbbbbbbbb", date: "2024-02-01", dateApproximate: true }),
        record({ id: "mem_cccccccccccc", date: null, dateUnknown: true }),
      ],
      null,
    );
    expect(timeline.milestones).toHaveLength(1);
    expect(timeline.approximateCount).toBe(1);
    expect(timeline.unknownCount).toBe(1);
  });

  it("marks undated entries explicitly", () => {
    const entry = toTimelineEntry(record({ date: null, dateUnknown: true }), "2023-01-15");
    expect(entry.dateUnknown).toBe(true);
    expect(entry.dateLabel).toBe("Date not recorded");
    expect(entry.age).toBeNull();
  });
});
