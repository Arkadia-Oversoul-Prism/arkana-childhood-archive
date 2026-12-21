import { ArchiveShell, type ArchiveShellInitial } from "@/components/app-shell";
import { Login } from "@/components/login";
import { listArchiveMedia } from "@/lib/archive";
import { hasFamilySession } from "@/lib/auth";
import { arkanaBirthDate } from "@/lib/config";
import { listMemoryRecords } from "@/lib/memories";
import { buildTimeline } from "@/lib/timeline";
import { countByKind, type ArchiveFolderSummary, type MediaCounts } from "@/lib/shared";

export const dynamic = "force-dynamic";

const EMPTY_COUNTS: MediaCounts = { all: 0, image: 0, video: 0, audio: 0, document: 0 };

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default async function ArchiveLayout({ children }: { children: React.ReactNode }) {
  if (!(await hasFamilySession())) {
    return <Login />;
  }

  const initial: ArchiveShellInitial = {
    media: [],
    counts: EMPTY_COUNTS,
    folders: [],
    records: [],
    timeline: null,
    warnings: [],
    errors: { media: "", memories: "", timeline: "" },
  };

  try {
    const listing = await listArchiveMedia();
    initial.media = listing.items;
    initial.counts = countByKind(listing.items);
    initial.folders = listing.folders.map(
      (folder): ArchiveFolderSummary => ({
        key: folder.key,
        name: folder.name,
        path: folder.path,
        count: folder.count,
        status: folder.status,
        error: folder.error,
      }),
    );
  } catch (error) {
    initial.errors.media = messageOf(error, "The gallery could not be opened.");
  }

  try {
    const result = await listMemoryRecords();
    initial.records = result.records;
    initial.warnings = result.warnings;
  } catch (error) {
    initial.errors.memories = messageOf(error, "Records could not be read.");
  }

  try {
    initial.timeline = buildTimeline(initial.records, arkanaBirthDate());
  } catch (error) {
    initial.errors.timeline = messageOf(error, "The timeline could not be built.");
  }

  return <ArchiveShell initial={initial}>{children}</ArchiveShell>;
}
