import { temporaryLinkForMediaPath } from "@/lib/archive";
import { requireFamily } from "@/lib/guard";
import { isSameOrigin, jsonPrivate } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_PATHS = 40;

/**
 * Mints short-lived Dropbox links for a batch of already-validated archive paths.
 * Links are never cached: each response is private and no-store.
 */
export async function POST(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;
  if (!isSameOrigin(request)) {
    return jsonPrivate({ error: "Cross-site requests are not accepted." }, { status: 403 });
  }

  let paths: unknown;
  try {
    const body = await request.json();
    paths = body?.paths;
  } catch {
    return jsonPrivate({ error: "A list of paths is required." }, { status: 400 });
  }
  if (!Array.isArray(paths) || paths.length === 0) {
    return jsonPrivate({ error: "A list of paths is required." }, { status: 400 });
  }
  if (paths.length > MAX_PATHS) {
    return jsonPrivate({ error: `Request at most ${MAX_PATHS} links at a time.` }, { status: 400 });
  }

  const links: Record<string, string | null> = {};
  for (const path of paths) {
    if (typeof path !== "string") continue;
    try {
      links[path] = await temporaryLinkForMediaPath(path);
    } catch {
      links[path] = null;
    }
  }
  return jsonPrivate({ links });
}
