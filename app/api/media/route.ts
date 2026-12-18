import { listArchiveMedia } from "@/lib/archive";
import { toErrorResponse } from "@/lib/errors";
import { requireFamily } from "@/lib/guard";
import { jsonPrivate } from "@/lib/http";
import { countByKind, filterAndSortMedia, isMediaKind, isSortKey } from "@/lib/media";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Returns archive media metadata only. Temporary viewing links are minted on
 * demand by /api/media/link so a large archive does not fan out hundreds of
 * Dropbox calls on every page load.
 */
export async function GET(request: Request) {
  const denied = await requireFamily();
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const kindParam = url.searchParams.get("kind");
    const sortParam = url.searchParams.get("sort");
    const listing = await listArchiveMedia();

    const items = filterAndSortMedia(listing.items, {
      kind: isMediaKind(kindParam) ? kindParam : "all",
      query: url.searchParams.get("q") ?? "",
      sort: isSortKey(sortParam) ? sortParam : "date_desc",
    });

    return jsonPrivate({
      items,
      total: items.length,
      counts: countByKind(listing.items),
      folders: listing.folders,
      root: listing.root,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
