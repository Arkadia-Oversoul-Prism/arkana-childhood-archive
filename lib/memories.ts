import { randomBytes } from "node:crypto";
import { archiveRoot, folderPath, type ArchiveFolderKey } from "@/lib/config";
import {
  downloadTextFile,
  getFileMetadata,
  isDropboxConfigured,
  listFolder,
  updateFile,
  uploadFile,
} from "@/lib/dropbox";
import { isApprovedMediaPath } from "@/lib/paths";
import {
  CATEGORY_LABELS,
  MEMORY_CATEGORIES,
  isMemoryCategory,
  type AiSuggestion,
  type MemoryCategory,
  type MemoryRecord,
} from "@/lib/shared";

/**
 * Portable memory records.
 *
 * Canonical form is JSON. A companion Markdown file carries the same fields so a
 * human can read the archive without this application. Nothing here invents a
 * date, event, quote or memory: absent facts stay absent.
 */

export { CATEGORY_LABELS, MEMORY_CATEGORIES, isMemoryCategory };
export type { AiSuggestion, MemoryCategory, MemoryRecord };

export const CATEGORY_FOLDERS: Record<MemoryCategory, ArchiveFolderKey> = {
  memory: "dailyMemories",
  milestone: "milestones",
  family: "family",
  letter: "letters",
  contribution: "arkanaContributions",
};

export type MemoryInput = {
  title: string;
  date: string | null;
  dateApproximate: boolean;
  dateUnknown: boolean;
  category: MemoryCategory;
  narrative: string;
  mediaPaths: string[];
  tags: string[];
  contributor: string;
  milestone: { stage: string; label: string } | null;
};

export const MEMORY_ID_PATTERN = /^mem_[a-z0-9]{6,32}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NARRATIVE = 50_000;
const MAX_TAGS = 30;
const MAX_MEDIA = 100;

export function newMemoryId(): string {
  return `mem_${randomBytes(8).toString("hex")}`;
}

function asString(value: unknown, field: string, errors: string[], max: number, required = false): string {
  if (value === undefined || value === null) {
    if (required) errors.push(`${field} is required.`);
    return "";
  }
  if (typeof value !== "string") {
    errors.push(`${field} must be text.`);
    return "";
  }
  const trimmed = value.trim();
  if (required && !trimmed) errors.push(`${field} is required.`);
  if (trimmed.length > max) errors.push(`${field} must be ${max} characters or fewer.`);
  return trimmed;
}

function asStringArray(value: unknown, field: string, errors: string[], maxItems: number, maxLength: number): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    errors.push(`${field} must be a list.`);
    return [];
  }
  if (value.length > maxItems) errors.push(`${field} must contain ${maxItems} items or fewer.`);
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      errors.push(`${field} must contain only text.`);
      continue;
    }
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.length > maxLength) errors.push(`${field} entries must be ${maxLength} characters or fewer.`);
    out.push(trimmed);
  }
  return out;
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

export function validateMemoryInput(raw: unknown, root: string = archiveRoot()): ValidationResult<MemoryInput> {
  const errors: string[] = [];
  const input = (raw ?? {}) as Record<string, unknown>;

  const title = asString(input.title, "Title", errors, 200, true);
  const narrative = asString(input.narrative, "Narrative", errors, MAX_NARRATIVE);
  const contributor = asString(input.contributor, "Contributor", errors, 100);
  const category = input.category;
  if (!isMemoryCategory(category)) errors.push("Category must be one of: " + MEMORY_CATEGORIES.join(", ") + ".");

  const dateUnknown = input.dateUnknown === true;
  const dateApproximate = input.dateApproximate === true;
  let date: string | null = null;
  if (input.date !== undefined && input.date !== null && input.date !== "") {
    if (typeof input.date !== "string" || !isValidIsoDate(input.date)) {
      errors.push("Date must be a real calendar date in YYYY-MM-DD form, or left empty.");
    } else {
      date = input.date;
    }
  }
  if (dateUnknown && date) errors.push("A record cannot have both a date and 'date unknown'.");
  if (!date && !dateUnknown) errors.push("Provide a documented date, or mark the date unknown.");

  const mediaPaths = asStringArray(input.mediaPaths, "Related media", errors, MAX_MEDIA, 500);
  for (const path of mediaPaths) {
    if (!isApprovedMediaPath(path, root)) {
      errors.push(`Related media must be a file inside an approved archive media folder: ${path}`);
    }
  }

  const tags = asStringArray(input.tags, "Tags", errors, MAX_TAGS, 40);

  let milestone: { stage: string; label: string } | null = null;
  if (input.milestone !== undefined && input.milestone !== null) {
    const source = input.milestone as Record<string, unknown>;
    if (typeof source !== "object") {
      errors.push("Milestone must be an object with stage and label.");
    } else {
      const stage = asString(source.stage, "Milestone stage", errors, 80);
      const label = asString(source.label, "Milestone label", errors, 120);
      if (stage || label) milestone = { stage, label };
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      narrative,
      contributor,
      category: category as MemoryCategory,
      date,
      dateApproximate,
      dateUnknown,
      mediaPaths,
      tags,
      milestone,
    },
  };
}

export function memoryPath(id: string, category: MemoryCategory, extension: "json" | "md"): string {
  return `${folderPath(CATEGORY_FOLDERS[category])}/${id}.${extension}`;
}

function frontMatterValue(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return JSON.stringify(value);
  return JSON.stringify(String(value));
}

export function recordToMarkdown(record: MemoryRecord): string {
  const lines = [
    "---",
    `id: ${frontMatterValue(record.id)}`,
    `title: ${frontMatterValue(record.title)}`,
    `date: ${frontMatterValue(record.date)}`,
    `dateApproximate: ${frontMatterValue(record.dateApproximate)}`,
    `dateUnknown: ${frontMatterValue(record.dateUnknown)}`,
    `category: ${frontMatterValue(record.category)}`,
    `contributor: ${frontMatterValue(record.contributor)}`,
    `tags: ${frontMatterValue(record.tags)}`,
    `mediaPaths: ${frontMatterValue(record.mediaPaths)}`,
    `createdAt: ${frontMatterValue(record.createdAt)}`,
    `updatedAt: ${frontMatterValue(record.updatedAt)}`,
    `milestone: ${frontMatterValue(record.milestone ? `${record.milestone.stage}${record.milestone.label ? ` — ${record.milestone.label}` : ""}` : null)}`,
    "---",
    "",
    `# ${record.title}`,
    "",
    record.narrative || "_No narrative was written for this record._",
    "",
  ];
  if (record.milestone) {
    lines.push("## Milestone", "", `- Stage: ${record.milestone.stage || "not recorded"}`, `- Label: ${record.milestone.label || "not recorded"}`, "");
  }
  if (record.mediaPaths.length > 0) {
    lines.push("## Related media", "", ...record.mediaPaths.map((path) => `- ${path}`), "");
  }
  lines.push(
    "## Provenance",
    "",
    `- Contributor: ${record.contributor || "not recorded"}`,
    `- Created: ${record.createdAt}`,
    `- Last modified: ${record.updatedAt}`,
    "",
  );
  if (record.aiSuggestions.length > 0) {
    lines.push("## AI suggestions (unapproved, not part of the record)", "");
    for (const suggestion of record.aiSuggestions) {
      lines.push(`- ${suggestion.text} _(${suggestion.source}, ${suggestion.generatedAt}, approved: ${suggestion.approved ? "yes" : "no"})_`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function parseFrontMatterValue(raw: string): unknown {
  const value = raw.trim();
  if (value === "null" || value === "") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  if (value.startsWith("[") || value.startsWith('"')) {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }
  return value;
}

/** Reads a record written by this app, or a hand-authored Markdown record. */
export function parseMemoryMarkdown(source: string): MemoryRecord | null {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;
  const fields: Record<string, unknown> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    fields[key] = parseFrontMatterValue(line.slice(separator + 1));
  }
  const body = match[2].replace(/^#\s+.*\r?\n+/, "").split(/\r?\n##\s/)[0].trim();
  const category = isMemoryCategory(fields.category) ? fields.category : "memory";
  const id = typeof fields.id === "string" ? fields.id : "";
  if (!MEMORY_ID_PATTERN.test(id)) return null;
  const mediaPaths = Array.isArray(fields.mediaPaths) ? fields.mediaPaths.filter((p): p is string => typeof p === "string") : [];
  const tags = Array.isArray(fields.tags) ? fields.tags.filter((t): t is string => typeof t === "string") : [];
  const milestoneText = typeof fields.milestone === "string" ? fields.milestone : "";
  const [stage, label] = milestoneText.split(" — ");
  const date = typeof fields.date === "string" && isValidIsoDate(fields.date) ? fields.date : null;
  return {
    id,
    title: typeof fields.title === "string" ? fields.title : "Untitled record",
    date,
    dateApproximate: fields.dateApproximate === true,
    dateUnknown: fields.dateUnknown === true || !date,
    category,
    narrative: body,
    mediaPaths,
    tags,
    contributor: typeof fields.contributor === "string" ? fields.contributor : "",
    createdAt: typeof fields.createdAt === "string" ? fields.createdAt : new Date(0).toISOString(),
    updatedAt: typeof fields.updatedAt === "string" ? fields.updatedAt : new Date(0).toISOString(),
    milestone: milestoneText ? { stage: stage ?? "", label: label ?? "" } : null,
    aiSuggestions: [],
  };
}

export function coerceStoredRecord(value: unknown): MemoryRecord | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== "string" || !MEMORY_ID_PATTERN.test(raw.id)) return null;
  if (!isMemoryCategory(raw.category)) return null;
  const date = typeof raw.date === "string" && isValidIsoDate(raw.date) ? raw.date : null;
  const milestoneRaw = raw.milestone as Record<string, unknown> | null | undefined;
  const suggestions = Array.isArray(raw.aiSuggestions)
    ? raw.aiSuggestions.filter((s): s is AiSuggestion => Boolean(s) && typeof (s as AiSuggestion).text === "string")
    : [];
  return {
    id: raw.id,
    title: typeof raw.title === "string" ? raw.title : "Untitled record",
    date,
    dateApproximate: raw.dateApproximate === true,
    dateUnknown: raw.dateUnknown === true || !date,
    category: raw.category,
    narrative: typeof raw.narrative === "string" ? raw.narrative : "",
    mediaPaths: Array.isArray(raw.mediaPaths) ? raw.mediaPaths.filter((p): p is string => typeof p === "string") : [],
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === "string") : [],
    contributor: typeof raw.contributor === "string" ? raw.contributor : "",
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date(0).toISOString(),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date(0).toISOString(),
    milestone: milestoneRaw && typeof milestoneRaw === "object"
      ? {
          stage: typeof milestoneRaw.stage === "string" ? milestoneRaw.stage : "",
          label: typeof milestoneRaw.label === "string" ? milestoneRaw.label : "",
        }
      : null,
    aiSuggestions: suggestions,
  };
}

async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

type ListCache = { expires: number; records: MemoryRecord[] };
let listCache: ListCache | null = null;

export function invalidateMemoryCache() {
  listCache = null;
}

export const MAX_RECORDS_SCANNED = 500;

export type MemoryListResult = {
  records: MemoryRecord[];
  truncated: boolean;
  warnings: string[];
};

/** Reads every record folder, preferring canonical JSON over Markdown. */
export async function listMemoryRecords(options: { force?: boolean } = {}): Promise<MemoryListResult> {
  if (!isDropboxConfigured()) throw new Error("Dropbox is not configured.");
  if (!options.force && listCache && listCache.expires > Date.now()) {
    return { records: listCache.records, truncated: false, warnings: [] };
  }

  const warnings: string[] = [];
  const candidates: { id: string; jsonPath: string | null; mdPath: string | null }[] = [];
  const seen = new Map<string, { id: string; jsonPath: string | null; mdPath: string | null }>();

  for (const category of MEMORY_CATEGORIES) {
    const folder = folderPath(CATEGORY_FOLDERS[category]);
    let entries;
    try {
      entries = await listFolder(folder);
    } catch (error) {
      warnings.push(`${CATEGORY_LABELS[category]}: ${error instanceof Error ? error.message : "folder unreadable"}`);
      continue;
    }
    for (const entry of entries) {
      if (entry.tag !== "file") continue;
      const match = entry.name.match(/^(mem_[a-z0-9]{6,32})\.(json|md)$/);
      if (!match) continue;
      const id = match[1];
      const existing = seen.get(id);
      const path = entry.pathDisplay || entry.pathLower;
      if (existing) {
        if (match[2] === "json") existing.jsonPath = path;
        else existing.mdPath = path;
      } else {
        const item = { id, jsonPath: match[2] === "json" ? path : null, mdPath: match[2] === "md" ? path : null };
        seen.set(id, item);
        candidates.push(item);
      }
    }
  }

  const truncated = candidates.length > MAX_RECORDS_SCANNED;
  const selected = candidates.slice(0, MAX_RECORDS_SCANNED);

  const loaded = await mapLimit(selected, 6, async (candidate) => {
    try {
      if (candidate.jsonPath) {
        const text = await downloadTextFile(candidate.jsonPath);
        if (text) {
          const record = coerceStoredRecord(JSON.parse(text));
          if (record) return record;
          warnings.push(`${candidate.id}: stored JSON is not a valid record.`);
        }
      }
      if (candidate.mdPath) {
        const text = await downloadTextFile(candidate.mdPath);
        if (text) {
          const record = parseMemoryMarkdown(text);
          if (record) return record;
        }
      }
    } catch (error) {
      warnings.push(`${candidate.id}: ${error instanceof Error ? error.message : "unreadable"}`);
    }
    return null;
  });

  const records = loaded
    .filter((record): record is MemoryRecord => record !== null)
    .sort((a, b) => {
      const aKey = a.date ?? a.createdAt;
      const bKey = b.date ?? b.createdAt;
      return bKey.localeCompare(aKey);
    });

  listCache = { expires: Date.now() + 20_000, records };
  return { records, truncated, warnings };
}

export async function getMemoryRecord(id: string): Promise<MemoryRecord | null> {
  if (!MEMORY_ID_PATTERN.test(id)) return null;
  const { records } = await listMemoryRecords();
  return records.find((record) => record.id === id) ?? null;
}

export async function createMemoryRecord(input: MemoryInput): Promise<MemoryRecord> {
  const now = new Date().toISOString();
  const record: MemoryRecord = {
    ...input,
    id: newMemoryId(),
    createdAt: now,
    updatedAt: now,
    aiSuggestions: [],
  };
  const json = Buffer.from(`${JSON.stringify(record, null, 2)}\n`, "utf8");
  const markdown = Buffer.from(recordToMarkdown(record), "utf8");
  await uploadFile(memoryPath(record.id, record.category, "json"), json, { autorename: false });
  await uploadFile(memoryPath(record.id, record.category, "md"), markdown, { autorename: false });
  invalidateMemoryCache();
  return record;
}

export async function updateMemoryRecord(
  existing: MemoryRecord,
  input: MemoryInput,
): Promise<MemoryRecord> {
  if (input.category !== existing.category) {
    throw new Error("A record's category cannot change after it is created, because that would move the file in Dropbox.");
  }
  const record: MemoryRecord = {
    ...existing,
    ...input,
    updatedAt: new Date().toISOString(),
    aiSuggestions: existing.aiSuggestions,
  };
  const jsonPath = memoryPath(record.id, record.category, "json");
  const mdPath = memoryPath(record.id, record.category, "md");

  const jsonMeta = await getFileMetadata(jsonPath);
  const json = Buffer.from(`${JSON.stringify(record, null, 2)}\n`, "utf8");
  if (jsonMeta?.rev) {
    await updateFile(jsonPath, json, jsonMeta.rev);
  } else {
    await uploadFile(jsonPath, json, { autorename: false });
  }

  const markdown = Buffer.from(recordToMarkdown(record), "utf8");
  const mdMeta = await getFileMetadata(mdPath);
  if (mdMeta?.rev) {
    await updateFile(mdPath, markdown, mdMeta.rev);
  } else {
    await uploadFile(mdPath, markdown, { autorename: false });
  }

  invalidateMemoryCache();
  return record;
}
