import { toErrorResponse } from "@/lib/errors";
import { requireFamily } from "@/lib/guard";
import { isSameOrigin, jsonPrivate } from "@/lib/http";
import {
  CATEGORY_LABELS,
  MEMORY_CATEGORIES,
  createMemoryRecord,
  isMemoryCategory,
  listMemoryRecords,
  validateMemoryInput,
} from "@/lib/memories";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const category = url.searchParams.get("category");
    const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const { records, truncated, warnings } = await listMemoryRecords();

    const filtered = records.filter((record) => {
      if (isMemoryCategory(category) && record.category !== category) return false;
      if (!query) return true;
      const haystack = [record.title, record.narrative, record.contributor, ...record.tags].join(" ").toLowerCase();
      return haystack.includes(query);
    });

    const counts = Object.fromEntries(
      MEMORY_CATEGORIES.map((key) => [key, records.filter((record) => record.category === key).length]),
    ) as Record<string, number>;

    return jsonPrivate({
      records: filtered,
      total: filtered.length,
      counts,
      categories: MEMORY_CATEGORIES.map((key) => ({ key, label: CATEGORY_LABELS[key] })),
      truncated,
      warnings,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;
  if (!isSameOrigin(request)) {
    return jsonPrivate({ error: "Cross-site requests are not accepted." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonPrivate({ error: "A JSON record body is required." }, { status: 400 });
  }

  const validated = validateMemoryInput(body);
  if (!validated.ok) {
    return jsonPrivate({ error: "That record is not valid yet.", details: validated.errors }, { status: 422 });
  }

  try {
    const record = await createMemoryRecord(validated.value);
    return jsonPrivate({ ok: true, record }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
