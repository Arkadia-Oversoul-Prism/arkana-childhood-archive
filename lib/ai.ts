/**
 * Optional AI integration point — intentionally inert in this release.
 *
 * The archive must be complete and usable with no AI service at all. When a
 * future release adds Gemini, it must:
 *   1. run only on the server, with its key read from the server environment;
 *   2. return suggestions separately from parent-written narrative;
 *   3. require a parent to review and approve every suggestion;
 *   4. never invent a date, event, quote or memory.
 *
 * Nothing in this module reads a key, calls a provider, or produces text.
 */

export type AiSuggestionRequest = {
  narrative: string;
  existingTags: string[];
};

export type AiSuggestionDraft = {
  text: string;
  source: string;
};

export const AI_INTEGRATION_POINT = "lib/ai.ts";

export function isAiConfigured(): boolean {
  return false;
}

export function aiAvailability(): { available: boolean; note: string } {
  return {
    available: false,
    note: "AI assistance is not enabled in this release. All records remain parent-written.",
  };
}

/**
 * Reserved signature for a future implementation. It throws rather than
 * fabricating a result so no caller can silently present invented text.
 */
export async function suggestMemoryHighlights(_request: AiSuggestionRequest): Promise<AiSuggestionDraft[]> {
  void _request;
  throw new Error("AI assistance is not enabled. No suggestion was generated.");
}
