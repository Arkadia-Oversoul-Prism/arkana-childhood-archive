import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Pure session-token and password primitives. Kept free of Next.js request
 * context so they can be exercised directly by tests.
 */

export const SESSION_VERSION = "v1";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

export type SessionPayload = {
  v: string;
  iat: number;
  exp: number;
  n: string;
};

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function hmac(value: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(value).digest();
}

/** Constant-time comparison that does not leak input length. */
export function constantTimeEqual(supplied: string, expected: string): boolean {
  const a = createHash("sha256").update(supplied, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export function verifyPassword(supplied: string, expected: string | null): boolean {
  if (!expected) return false;
  return constantTimeEqual(supplied, expected);
}

export function signSession(payload: SessionPayload, secret: string): string {
  const encoded = base64url(JSON.stringify(payload));
  const body = `${SESSION_VERSION}.${encoded}`;
  return `${body}.${base64url(hmac(body, secret))}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  secret: string | null,
  nowMs: number = Date.now(),
): SessionPayload | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [version, encoded, suppliedSignature] = parts;
  if (version !== SESSION_VERSION) return null;

  const body = `${version}.${encoded}`;
  const expected = hmac(body, secret);
  let supplied: Buffer;
  try {
    supplied = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return null;
  }
  if (supplied.length !== expected.length) return null;
  if (!timingSafeEqual(supplied, expected)) return null;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    typeof payload?.iat !== "number" ||
    typeof payload?.exp !== "number" ||
    typeof payload?.n !== "string" ||
    payload.v !== SESSION_VERSION
  ) {
    return null;
  }
  if (payload.exp <= nowMs) return null;
  if (payload.iat > nowMs + 60_000) return null;
  return payload;
}
