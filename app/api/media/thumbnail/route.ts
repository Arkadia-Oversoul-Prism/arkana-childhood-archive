import { archiveRoot } from "@/lib/config";
import { getThumbnail } from "@/lib/dropbox";
import { requireFamily } from "@/lib/guard";
import { mediaKindForName } from "@/lib/media";
import { isApprovedMediaPath, normalizeDropboxPath } from "@/lib/paths";
import { isThumbnailSize } from "@/lib/shared";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Serves a Dropbox-generated thumbnail for an approved photograph.
 *
 * The original file is never copied anywhere: Dropbox renders the preview and
 * this route relays it to a signed-in family session. The response is private
 * and the server keeps only a small bounded cache, so the gallery never loads
 * full-resolution originals to draw its grid.
 */
export async function GET(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;

  const url = new URL(request.url);
  const raw = url.searchParams.get("path");
  if (!raw) return new Response("A path is required.", { status: 400 });

  const path = normalizeDropboxPath(raw);
  if (!isApprovedMediaPath(path, archiveRoot())) {
    return new Response("Not found.", { status: 404 });
  }

  const name = path.split("/").pop() ?? "";
  if (mediaKindForName(name) !== "image") {
    return new Response("No thumbnail is available for this file.", { status: 415 });
  }

  const requestedSize = url.searchParams.get("size");
  const size = isThumbnailSize(requestedSize) ? requestedSize : "w480h320";

  let thumbnail;
  try {
    thumbnail = await getThumbnail(path, size);
  } catch {
    return new Response("The preview could not be read.", { status: 503 });
  }
  if (!thumbnail) {
    return new Response("No preview is available.", { status: 404 });
  }

  return new Response(new Uint8Array(thumbnail.data), {
    status: 200,
    headers: {
      "Content-Type": thumbnail.contentType,
      "Cache-Control": "private, max-age=3600",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
