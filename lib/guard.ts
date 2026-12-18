import { hasFamilySession } from "@/lib/auth";
import { unauthorized } from "@/lib/http";

/**
 * Single guard used by every private route handler.
 * Returns a ready-to-return 401 response, or null when the family session is valid.
 */
export async function requireFamily(): Promise<Response | null> {
  return (await hasFamilySession()) ? null : unauthorized();
}
