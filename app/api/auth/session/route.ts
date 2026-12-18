import { aiAvailability } from "@/lib/ai";
import { hasFamilySession, isAuthConfigured } from "@/lib/auth";
import { jsonPrivate } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return jsonPrivate({
    authenticated: await hasFamilySession(),
    authConfigured: isAuthConfigured(),
    ai: aiAvailability(),
  });
}
