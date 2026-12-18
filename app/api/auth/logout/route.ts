import { clearFamilySession } from "@/lib/auth";
import { isSameOrigin, jsonPrivate } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return jsonPrivate({ error: "Cross-site requests are not accepted." }, { status: 403 });
  }
  await clearFamilySession();
  return jsonPrivate({ ok: true });
}
