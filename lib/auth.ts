import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import {
  SESSION_MAX_AGE_SECONDS,
  SESSION_VERSION,
  signSession,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth-token";
import { familyPassword, sessionSecret } from "@/lib/config";

export const SESSION_COOKIE = "arkana_family_session";

export { SESSION_MAX_AGE_SECONDS, verifyPassword };

export function isAuthConfigured(): boolean {
  return familyPassword() !== null && sessionSecret() !== null;
}

function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    maxAge,
  };
}

export async function createFamilySession() {
  const secret = sessionSecret();
  if (!secret) throw new Error("SESSION_SECRET must be configured with at least 32 characters.");
  const now = Date.now();
  const payload: SessionPayload = {
    v: SESSION_VERSION,
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS * 1000,
    n: randomBytes(18).toString("base64url"),
  };
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession(payload, secret), sessionCookieOptions(SESSION_MAX_AGE_SECONDS));
}

export async function clearFamilySession() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", sessionCookieOptions(0));
}

export async function readFamilySession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value, sessionSecret());
}

export async function hasFamilySession(): Promise<boolean> {
  return (await readFamilySession()) !== null;
}
