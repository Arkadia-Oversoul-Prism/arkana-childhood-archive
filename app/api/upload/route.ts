import { toMediaItem } from "@/lib/media";
import { toErrorResponse } from "@/lib/errors";
import { requireFamily } from "@/lib/guard";
import { isSameOrigin, jsonPrivate } from "@/lib/http";
import { uploadStreamToDropbox, validateUploadRequest } from "@/lib/upload";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Accepts a raw request body and streams it into the approved Dropbox folder.
 * The destination path is derived server-side from `folder` + sanitised `name`;
 * a browser can never supply an arbitrary Dropbox path.
 */
export async function POST(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;
  if (!isSameOrigin(request)) {
    return jsonPrivate({ error: "Cross-site requests are not accepted." }, { status: 403 });
  }

  const url = new URL(request.url);
  const declaredLength = request.headers.get("content-length");
  const size = declaredLength === null ? null : Number(declaredLength);

  const validation = validateUploadRequest({
    folder: url.searchParams.get("folder"),
    filename: url.searchParams.get("name"),
    size: Number.isFinite(size) ? size : null,
  });
  if (!validation.ok) {
    return jsonPrivate({ error: validation.error }, { status: validation.status });
  }

  try {
    const entry = await uploadStreamToDropbox({
      body: request.body,
      targetPath: validation.path,
      maxBytes: validation.maxBytes,
      expectedKind: validation.kind,
    });
    const item = toMediaItem(entry, validation.folder);
    return jsonPrivate(
      {
        ok: true,
        item,
        storedPath: entry.pathDisplay || entry.pathLower,
        renamedByDropbox: Boolean(item && item.name !== validation.filename),
      },
      { status: 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
