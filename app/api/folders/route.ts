import { listFolderContents } from "@/lib/archive";
import { ARCHIVE_FOLDER_KEYS, type ArchiveFolderKey } from "@/lib/config";
import { toErrorResponse } from "@/lib/errors";
import { requireFamily } from "@/lib/guard";
import { jsonPrivate } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isFolderKey(value: string | null): value is ArchiveFolderKey {
  return typeof value === "string" && (ARCHIVE_FOLDER_KEYS as string[]).includes(value);
}

/** Read-only browsing for the non-media archive folders. */
export async function GET(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;

  const key = new URL(request.url).searchParams.get("key");
  if (!isFolderKey(key)) {
    return jsonPrivate({ error: "Unknown archive folder.", folders: ARCHIVE_FOLDER_KEYS }, { status: 400 });
  }

  try {
    return jsonPrivate(await listFolderContents(key));
  } catch (error) {
    return toErrorResponse(error);
  }
}
