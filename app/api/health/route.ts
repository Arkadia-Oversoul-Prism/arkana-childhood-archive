import { NextResponse } from "next/server";
import { isAuthConfigured } from "@/lib/auth";
import { archiveRoot, missingDropboxEnv } from "@/lib/config";
import { checkDropboxHealth, isDropboxConfigured } from "@/lib/dropbox";
import { jsonPublic } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const startedAt = Date.now();

/**
 * Public health endpoint for Render. It never requires authentication and never
 * returns a credential, token or secret. `?deep=1` forces a fresh Dropbox probe.
 */
export async function GET(request: Request) {
  const deep = new URL(request.url).searchParams.get("deep") === "1";
  const authConfigured = isAuthConfigured();
  const dropboxConfigured = isDropboxConfigured();
  const dropbox = await checkDropboxHealth({ force: deep });

  const commit =
    process.env.RENDER_GIT_COMMIT ?? process.env.GIT_COMMIT ?? process.env.VERCEL_GIT_COMMIT_SHA ?? null;

  const healthy = authConfigured;
  const body = {
    status: healthy ? (dropboxConfigured && !dropbox.authenticated ? "degraded" : "ok") : "unconfigured",
    service: "arkana-childhood-archive",
    version: process.env.npm_package_version ?? "0.1.0",
    commit,
    branch: process.env.RENDER_GIT_BRANCH ?? null,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    time: new Date().toISOString(),
    auth: {
      configured: authConfigured,
    },
    dropbox: {
      configured: dropboxConfigured,
      authenticated: dropbox.authenticated,
      archiveRootReachable: dropbox.archiveRootReachable,
      archiveRoot: archiveRoot(),
      missingEnvironmentVariables: missingDropboxEnv(),
      error: dropbox.error ?? null,
      diagnostic: dropbox.diagnostic ?? null,
    },
  };

  return jsonPublic(body, { status: healthy ? 200 : 503 });
}

export async function HEAD() {
  const healthy = isAuthConfigured();
  return new NextResponse(null, { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
