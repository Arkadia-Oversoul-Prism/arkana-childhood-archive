import type {
  AgeAtEvent,
  MemoryRecord,
  Timeline,
  TimelineEntry,
  TimelineMonth,
  TimelineYear,
} from "@/lib/shared";

/**
 * Timeline logic. Age is only ever computed from a documented birth date and a
 * documented record date. Nothing is inferred from photographs.
 */

export type { AgeAtEvent, Timeline, TimelineEntry, TimelineMonth, TimelineYear };

function parseDateParts(iso: string): { year: number; month: number; day: number } | null {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function formatLongDate(iso: string): string {
  const parts = parseDateParts(iso);
  if (!parts) return iso;
  return `${parts.day} ${MONTH_NAMES[parts.month - 1]} ${parts.year}`;
}

function addMonthsClamped(birth: { year: number; month: number; day: number }, months: number) {
  const total = birth.month - 1 + months;
  const year = birth.year + Math.floor(total / 12);
  const month = (total % 12 + 12) % 12 + 1;
  const day = Math.min(birth.day, daysInMonth(year, month));
  return { year, month, day };
}

export function ageAt(dateISO: string, birthISO: string): AgeAtEvent | null {
  const date = parseDateParts(dateISO);
  const birth = parseDateParts(birthISO);
  if (!date || !birth) return null;

  const asUtc = (p: { year: number; month: number; day: number }) => Date.UTC(p.year, p.month - 1, p.day);
  const totalDays = Math.round((asUtc(date) - asUtc(birth)) / 86_400_000);
  if (totalDays < 0) {
    return { years: 0, months: 0, days: 0, totalDays, label: "before birth", beforeBirth: true };
  }

  let months = (date.year - birth.year) * 12 + (date.month - birth.month);
  if (date.day < birth.day) months -= 1;
  if (months < 0) months = 0;

  const anchor = addMonthsClamped(birth, months);
  const days = Math.max(0, Math.round((asUtc(date) - asUtc(anchor)) / 86_400_000));

  const years = Math.floor(months / 12);
  const remainderMonths = months % 12;

  const parts: string[] = [];
  if (years > 0) {
    parts.push(`${years} ${years === 1 ? "year" : "years"}`);
    if (remainderMonths > 0) parts.push(`${remainderMonths} ${remainderMonths === 1 ? "month" : "months"}`);
  } else if (months > 0) {
    parts.push(`${months} ${months === 1 ? "month" : "months"}`);
    if (days > 0) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
  } else {
    parts.push(days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "newborn");
  }

  return { years, months: remainderMonths, days, totalDays, label: parts.join(", "), beforeBirth: false };
}

export function toTimelineEntry(record: MemoryRecord, birthDate: string | null): TimelineEntry {
  const age = record.date && birthDate ? ageAt(record.date, birthDate) : null;
  return {
    id: record.id,
    title: record.title,
    category: record.category,
    date: record.date,
    dateLabel: record.date ? formatLongDate(record.date) : "Date not recorded",
    dateApproximate: record.dateApproximate,
    dateUnknown: record.dateUnknown || !record.date,
    age,
    ageLabel: age ? age.label : null,
    year: record.date ? record.date.slice(0, 4) : null,
    month: record.date ? record.date.slice(0, 7) : null,
    milestone: record.milestone,
    mediaPaths: record.mediaPaths,
    narrative: record.narrative,
    tags: record.tags,
    contributor: record.contributor,
  };
}

export function buildTimeline(records: MemoryRecord[], birthDate: string | null): Timeline {
  const entries = records.map((record) => toTimelineEntry(record, birthDate));

  const dated = entries
    .filter((entry) => entry.date)
    .sort((a, b) => (a.date as string).localeCompare(b.date as string));
  const undated = entries.filter((entry) => !entry.date);

  const yearMap = new Map<string, Map<string, TimelineEntry[]>>();
  for (const entry of dated) {
    const year = entry.year as string;
    const month = entry.month as string;
    if (!yearMap.has(year)) yearMap.set(year, new Map());
    const monthMap = yearMap.get(year)!;
    if (!monthMap.has(month)) monthMap.set(month, []);
    monthMap.get(month)!.push(entry);
  }

  const years: TimelineYear[] = [...yearMap.entries()].map(([year, months]) => ({
    key: year,
    label: year,
    months: [...months.entries()].map(([month, monthEntries]) => ({
      key: month,
      label: `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${year}`,
      entries: monthEntries,
    })),
  }));

  return {
    birthDate,
    entries: dated,
    undated,
    years,
    milestones: dated.filter((entry) => entry.category === "milestone" || entry.milestone !== null),
    approximateCount: entries.filter((entry) => entry.dateApproximate).length,
    unknownCount: entries.filter((entry) => entry.dateUnknown).length,
  };
}
