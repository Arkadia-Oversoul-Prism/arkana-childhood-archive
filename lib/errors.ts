import { DropboxNotConfiguredError, DropboxUnavailableError } from "@/lib/dropbox";
import { jsonPrivate } from "@/lib/http";
import { UploadError } from "@/lib/upload";

/**
 * Maps known failures to safe responses. Unknown errors are logged server-side
 * and reported generically, so internal detail never reaches the browser.
 */
export function toErrorResponse(error: unknown): Response {
  if (error instanceof UploadError) {
    return jsonPrivate({ error: error.message }, { status: error.status });
  }
  if (error instanceof DropboxNotConfiguredError) {
    return jsonPrivate({ error: error.message }, { status: 503 });
  }
  if (error instanceof DropboxUnavailableError) {
    return jsonPrivate({ error: error.message }, { status: 503 });
  }
  if (error instanceof Error && error.message) {
    return jsonPrivate({ error: error.message }, { status: 400 });
  }
  console.error("Unhandled archive error", error);
  return jsonPrivate({ error: "Something went wrong in the archive." }, { status: 500 });
}
