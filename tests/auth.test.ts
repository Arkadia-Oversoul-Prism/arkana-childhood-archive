import { describe, expect, it } from "vitest";
import {
  SESSION_VERSION,
  constantTimeEqual,
  signSession,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth-token";

const SECRET = "s".repeat(48);

function payload(overrides: Partial<SessionPayload> = {}): SessionPayload {
  const now = Date.now();
  return { v: SESSION_VERSION, iat: now, exp: now + 60_000, n: "nonce-value", ...overrides };
}

describe("session tokens", () => {
  it("round-trips a signed payload", () => {
    const token = signSession(payload(), SECRET);
    const verified = verifySessionToken(token, SECRET);
    expect(verified).not.toBeNull();
    expect(verified?.v).toBe(SESSION_VERSION);
  });

  it("produces a three-part token", () => {
    expect(signSession(payload(), SECRET).split(".")).toHaveLength(3);
  });

  it("gives two sessions different tokens", () => {
    const a = signSession(payload({ n: "one" }), SECRET);
    const b = signSession(payload({ n: "two" }), SECRET);
    expect(a).not.toBe(b);
  });

  it("rejects a tampered payload", () => {
    const token = signSession(payload(), SECRET);
    const [version, encoded, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify(payload({ n: "forged" }))).toString("base64url");
    expect(verifySessionToken(`${version}.${forged}.${signature}`, SECRET)).toBeNull();
    expect(encoded).not.toBe(forged);
  });

  it("rejects a tampered signature", () => {
    const token = signSession(payload(), SECRET);
    const [version, encoded] = token.split(".");
    expect(verifySessionToken(`${version}.${encoded}.deadbeef`, SECRET)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    const token = signSession(payload(), "another-secret-that-is-long-enough-123");
    expect(verifySessionToken(token, SECRET)).toBeNull();
  });

  it("rejects an expired token", () => {
    const now = Date.now();
    const token = signSession(payload({ iat: now - 120_000, exp: now - 1_000 }), SECRET);
    expect(verifySessionToken(token, SECRET, now)).toBeNull();
  });

  it("rejects a token that expires exactly now", () => {
    const now = Date.now();
    const token = signSession(payload({ iat: now - 10_000, exp: now }), SECRET);
    expect(verifySessionToken(token, SECRET, now)).toBeNull();
  });

  it("rejects a token issued in the future", () => {
    const now = Date.now();
    const token = signSession(payload({ iat: now + 5 * 60_000, exp: now + 60 * 60_000 }), SECRET);
    expect(verifySessionToken(token, SECRET, now)).toBeNull();
  });

  it("rejects malformed and missing tokens", () => {
    expect(verifySessionToken(undefined, SECRET)).toBeNull();
    expect(verifySessionToken(null, SECRET)).toBeNull();
    expect(verifySessionToken("", SECRET)).toBeNull();
    expect(verifySessionToken("not-a-token", SECRET)).toBeNull();
    expect(verifySessionToken("v1.only-two", SECRET)).toBeNull();
    expect(verifySessionToken("v9.abc.def", SECRET)).toBeNull();
  });

  it("refuses to verify without a secret", () => {
    const token = signSession(payload(), SECRET);
    expect(verifySessionToken(token, null)).toBeNull();
  });
});

describe("password comparison", () => {
  it("accepts the exact phrase", () => {
    expect(verifyPassword("correct horse battery", "correct horse battery")).toBe(true);
  });

  it("rejects a different phrase", () => {
    expect(verifyPassword("correct horse batter", "correct horse battery")).toBe(false);
    expect(verifyPassword("", "correct horse battery")).toBe(false);
  });

  it("rejects when no phrase is configured", () => {
    expect(verifyPassword("anything", null)).toBe(false);
  });

  it("compares in constant time without leaking length", () => {
    expect(constantTimeEqual("a", "a")).toBe(true);
    expect(constantTimeEqual("a", "b")).toBe(false);
    expect(constantTimeEqual("short", "a much longer value")).toBe(false);
  });
});
