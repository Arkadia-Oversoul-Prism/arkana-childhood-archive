import { FamilyView } from "@/components/family-view";
import { listFamilyFolder } from "@/lib/archive";
import type { FamilyFolderBundle } from "@/lib/shared";

export const dynamic = "force-dynamic";

export default async function FamilyPage() {
  let familyFolder: FamilyFolderBundle;
  try {
    familyFolder = await listFamilyFolder();
  } catch (error) {
    familyFolder = {
      key: "family",
      name: "07_FAMILY",
      path: "",
      entries: [],
      status: "error",
      error: error instanceof Error ? error.message : "This folder could not be read.",
    };
  }
  return <FamilyView familyFolder={familyFolder} />;
}
