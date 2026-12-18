import { toErrorResponse } from "@/lib/errors";
import { requireFamily } from "@/lib/guard";
import { isSameOrigin, jsonPrivate, notFound } from "@/lib/http";
import {
  getMemoryRecord,
  isMemoryCategory,
  updateMemoryRecord,
  validateMemoryInput,
} from "@/lib/memories";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const denied = await requireFamily();
  if (denied) return denied;

  const { id } = await context.params;
  try {
    const record = await getMemoryRecord(id);
    if (!record) return notFound("That memory record was not found.");
    return jsonPrivate({ record });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const denied = await requireFamily();
  if (denied) return denied;
  if (!isSameOrigin(request)) {
    return jsonPrivate({ error: "Cross-site requests are not accepted." }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonPrivate({ error: "A JSON record body is required." }, { status: 400 });
  }

  try {
    const existing = await getMemoryRecord(id);
    if (!existing) return notFound("That memory record was not found.");

    // A PATCH may carry only the fields that changed; merge before validating
    // so an edit cannot silently drop a date or a category.
    const merged = { ...existing, ...(typeof body === "object" && body !== null ? body : {}) };
    const validated = validateMemoryInput(merged);
    if (!validated.ok) {
      return jsonPrivate({ error: "That record is not valid yet.", details: validated.errors }, { status: 422 });
    }
    if (!isMemoryCategory(validated.value.category)) {
      return jsonPrivate({ error: "Unknown record category." }, { status: 422 });
    }

    const record = await updateMemoryRecord(existing, validated.value);
    return jsonPrivate({ ok: true, record });
  } catch (error) {
    return toErrorResponse(error);
  }
}

/** The archive never deletes family records from the application. */
export async function DELETE() {
  const denied = await requireFamily();
  if (denied) return denied;
  return jsonPrivate(
    {
      error:
        "Records are never deleted from the archive by this application. Remove or correct the file directly in Dropbox if that is truly intended.",
    },
    { status: 405 },
  );
}
