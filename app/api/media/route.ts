import { NextResponse } from "next/server";
import { Dropbox } from "@dropbox/dropbox";
import { hasFamilySession } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Entry = { ".tag": string; name?: string; path_lower?: string; path_display?: string; server_modified?: string };

async function getDropboxClient() {
  const { DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN } = process.env;
  if (!DROPBOX_APP_KEY || !DROPBOX_APP_SECRET || !DROPBOX_REFRESH_TOKEN) throw new Error("Dropbox connection credentials are missing.");
  const response = await fetch("https://api.dropbox.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: DROPBOX_REFRESH_TOKEN, client_id: DROPBOX_APP_KEY, client_secret: DROPBOX_APP_SECRET }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Dropbox could not authorize this archive connection.");
  const data = await response.json();
  return new Dropbox({ accessToken: data.access_token });
}

export async function GET() {
  if (!await hasFamilySession()) return NextResponse.json({ error: "Family access required." }, { status: 401 });
  try {
    const dbx = await getDropboxClient();
    const root = process.env.DROPBOX_ARCHIVE_ROOT || "/ARKANA_CHILDHOOD_ARCHIVE";
    const folders = [`${root}/02_PHOTOGRAPHS`, `${root}/03_VIDEO`, `${root}/04_AUDIO`];
    const entries: Entry[] = [];
    for (const path of folders) {
      try {
        const result = await dbx.filesListFolder({ path, recursive: false, limit: 200 });
        entries.push(...(result.result.entries as Entry[]).filter(e => e[".tag"] === "file"));
        let cursor = result.result.cursor;
        let hasMore = result.result.has_more;
        while (hasMore) {
          const next = await dbx.filesListFolderContinue({ cursor });
          entries.push(...(next.result.entries as Entry[]).filter(e => e[".tag"] === "file"));
          cursor = next.result.cursor; hasMore = next.result.has_more;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (!message.includes("path/not_found")) throw error;
      }
    }
    const items = await Promise.all(entries.map(async entry => {
      const path = entry.path_lower || entry.path_display || "";
      const ext = (entry.name || "").split(".").pop()?.toLowerCase() || "";
      const kind = ["jpg","jpeg","png","gif","webp","heic","tif","tiff"].includes(ext) ? "image" : ["mp4","mov","m4v","webm"].includes(ext) ? "video" : "other";
      let previewUrl: string | null = null;
      if (kind === "image") {
        try { const link = await dbx.filesGetTemporaryLink({ path }); previewUrl = link.result.link; } catch { /* Keep the original record visible if preview generation fails. */ }
      }
      return { name: entry.name || "Untitled memory", path, kind, previewUrl, modified: entry.server_modified || null };
    }));
    items.sort((a,b) => (b.modified || "").localeCompare(a.modified || ""));
    return NextResponse.json({ items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Dropbox error.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
