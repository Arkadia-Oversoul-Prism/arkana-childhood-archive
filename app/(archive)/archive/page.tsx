import { ArchiveView } from "@/components/archive-view";
import { listArchiveOverview } from "@/lib/archive";
import type { ArchiveOverview } from "@/lib/shared";

export const dynamic = "force-dynamic";

export default async function ArchivePage() {
  let overview: ArchiveOverview;
  try {
    overview = await listArchiveOverview();
  } catch (error) {
    overview = {
      root: "",
      folders: [],
      mediaCounts: { all: 0, image: 0, video: 0, audio: 0, document: 0 },
      recordCount: 0,
      recent: [],
      configured: false,
      warnings: [error instanceof Error ? error.message : "The archive could not be read."],
    };
  }
  return <ArchiveView overview={overview} />;
}
