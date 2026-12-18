import { temporaryLinkForMediaPath } from "@/lib/archive";
import { archiveRoot } from "@/lib/config";
import { toErrorResponse } from "@/lib/errors";
import { requireFamily } from "@/lib/guard";
import { jsonPrivate, notFound } from "@/lib/http";
import { isApprovedMediaPath, normalizeDropboxPath } from "@/lib/paths";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Detail view for one media file: validated path plus a fresh temporary link. */
export async function GET(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;

  const raw = new URL(request.url).searchParams.get("path");
  if (!raw) return jsonPrivate({ error: "A path is required." }, { status: 400 });
  const path = normalizeDropboxPath(raw);
  if (!isApprovedMediaPath(path, archiveRoot())) return notFound("That file is not part of an approved media folder.");

  try {
    const url = await temporaryLinkForMediaPath(path);
    return jsonPrivate({ path, url });
  } catch (error) {
    return toErrorResponse(error);
  }
}
