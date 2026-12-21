import { LettersView } from "@/components/letters-view";
import { listLetters } from "@/lib/archive";
import type { LettersBundle } from "@/lib/shared";

export const dynamic = "force-dynamic";

export default async function LettersPage() {
  let bundle: LettersBundle;
  try {
    bundle = await listLetters();
  } catch (error) {
    bundle = {
      records: [],
      files: [],
      warnings: [error instanceof Error ? error.message : "Letters could not be read."],
    };
  }
  return <LettersView bundle={bundle} />;
}
