import { arkanaBirthDate } from "@/lib/config";
import { toErrorResponse } from "@/lib/errors";
import { requireFamily } from "@/lib/guard";
import { jsonPrivate } from "@/lib/http";
import { listMemoryRecords } from "@/lib/memories";
import { buildTimeline } from "@/lib/timeline";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Chronological view built only from documented dates. */
export async function GET() {
  const denied = await requireFamily();
  if (denied) return denied;

  try {
    const { records, warnings, truncated } = await listMemoryRecords();
    const birthDate = arkanaBirthDate();
    const timeline = buildTimeline(records, birthDate);
    return jsonPrivate({
      ...timeline,
      birthDateDocumented: birthDate !== null,
      warnings,
      truncated,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
