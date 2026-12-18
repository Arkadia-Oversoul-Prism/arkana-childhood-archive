import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "arkana_family_session";
const MAX_AGE = 60 * 60 * 24 * 14;

function signature(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function verifyFamilyPassword(password: string) {
  const expected = process.env.FAMILY_ACCESS_PASSWORD;
  if (!expected) throw new Error("FAMILY_ACCESS_PASSWORD is not configured.");
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createFamilySession() {
  const value = `${Date.now() + MAX_AGE * 1000}`;
  const token = `${value}.${signature(value)}`;
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE });
}

export async function clearFamilySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function hasFamilySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return false;
  const [expires, supplied] = token.split(".");
  if (!expires || !supplied || Number(expires) < Date.now()) return false;
  const expected = signature(expires);
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
