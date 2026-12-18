import { createFamilySession, isAuthConfigured } from "@/lib/auth";
import { verifyPassword } from "@/lib/auth-token";
import { familyPassword } from "@/lib/config";
import { clientKey, isSameOrigin, jsonPrivate } from "@/lib/http";
import { clearLimit, inspectLimit, registerFailure } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BODY_BYTES = 4096;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return jsonPrivate({ error: "Cross-site requests are not accepted." }, { status: 403 });
  }
  if (!isAuthConfigured()) {
    return jsonPrivate(
      { error: "Family access is not configured yet. Set FAMILY_ACCESS_PASSWORD and SESSION_SECRET." },
      { status: 503 },
    );
  }

  const key = clientKey(request);
  const before = inspectLimit(key);
  if (before.blocked) {
    return jsonPrivate(
      { error: "Too many attempts. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(before.retryAfterSeconds) } },
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_BODY_BYTES) {
    return jsonPrivate({ error: "That request was too large." }, { status: 413 });
  }

  let password = "";
  try {
    const body = await request.json();
    if (typeof body?.password === "string") password = body.password;
  } catch {
    return jsonPrivate({ error: "Enter the family access phrase." }, { status: 400 });
  }

  if (!verifyPassword(password, familyPassword())) {
    const after = registerFailure(key);
    if (after.blocked) {
      return jsonPrivate(
        { error: "Too many attempts. Please wait before trying again." },
        { status: 429, headers: { "Retry-After": String(after.retryAfterSeconds) } },
      );
    }
    return jsonPrivate({ error: "That access phrase wasn't recognised.", remaining: after.remaining }, { status: 401 });
  }

  clearLimit(key);
  await createFamilySession();
  return jsonPrivate({ ok: true });
}
