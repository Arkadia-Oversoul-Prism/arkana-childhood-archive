import { NextResponse } from "next/server";

/** Private archive responses must never be stored by a shared cache. */
export const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};

export function jsonPrivate(data: unknown, init: ResponseInit = {}) {
  return NextResponse.json(data, {
    ...init,
    headers: { ...PRIVATE_HEADERS, ...(init.headers ?? {}) },
  });
}

export function jsonPublic(data: unknown, init: ResponseInit = {}) {
  return NextResponse.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init.headers ?? {}) },
  });
}

export function unauthorized() {
  return jsonPrivate({ error: "Family access required." }, { status: 401 });
}

export function badRequest(error: string, extra: Record<string, unknown> = {}) {
  return jsonPrivate({ error, ...extra }, { status: 400 });
}

export function notFound(error = "Not found.") {
  return jsonPrivate({ error }, { status: 404 });
}

export function serverError(error: string, status = 503) {
  return jsonPrivate({ error }, { status });
}

/**
 * Client identity for rate limiting. Behind a proxy the last X-Forwarded-For
 * entry is the address the proxy actually saw, so a client-supplied prefix
 * cannot be used to rotate buckets.
 */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((hop) => hop.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Rejects cross-site state-changing requests. The session cookie is SameSite=strict,
 * which already blocks most CSRF; this is a second, explicit guard.
 */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const requestHost = request.headers.get("host");
    return !requestHost || originHost === requestHost;
  } catch {
    return false;
  }
}
