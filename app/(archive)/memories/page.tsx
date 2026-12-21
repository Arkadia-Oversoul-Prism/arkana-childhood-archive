import { Suspense } from "react";
import { MemoriesView } from "@/components/memories-view";

export const dynamic = "force-dynamic";

export default function MemoriesPage() {
  return (
    <Suspense fallback={<p className="state">Opening the journal…</p>}>
      <MemoriesView />
    </Suspense>
  );
}
