import { beforeEach, describe, expect, it } from "vitest";
import { LOGIN_POLICY, clearLimit, inspectLimit, registerFailure, resetLimits } from "@/lib/rate-limit";

beforeEach(() => resetLimits());

describe("login rate limiting", () => {
  it("starts open", () => {
    expect(inspectLimit("ip-1")).toEqual({ blocked: false, remaining: LOGIN_POLICY.maxFailures, retryAfterSeconds: 0 });
  });

  it("counts failures down to the limit", () => {
    const now = 1_000_000;
    for (let attempt = 1; attempt < LOGIN_POLICY.maxFailures; attempt += 1) {
      const state = registerFailure("ip-1", LOGIN_POLICY, now);
      expect(state.blocked).toBe(false);
      expect(state.remaining).toBe(LOGIN_POLICY.maxFailures - attempt);
    }
  });

  it("blocks once the limit is reached", () => {
    const now = 1_000_000;
    let state = inspectLimit("ip-1", LOGIN_POLICY, now);
    for (let attempt = 0; attempt < LOGIN_POLICY.maxFailures; attempt += 1) {
      state = registerFailure("ip-1", LOGIN_POLICY, now);
    }
    expect(state.blocked).toBe(true);
    expect(state.retryAfterSeconds).toBe(Math.ceil(LOGIN_POLICY.blockMs / 1000));
  });

  it("stays blocked for the whole block window and then reopens", () => {
    const now = 1_000_000;
    for (let attempt = 0; attempt < LOGIN_POLICY.maxFailures; attempt += 1) registerFailure("ip-1", LOGIN_POLICY, now);
    expect(inspectLimit("ip-1", LOGIN_POLICY, now + LOGIN_POLICY.blockMs - 1).blocked).toBe(true);
    expect(inspectLimit("ip-1", LOGIN_POLICY, now + LOGIN_POLICY.blockMs + 1).blocked).toBe(false);
  });

  it("forgets failures older than the window", () => {
    const now = 1_000_000;
    for (let attempt = 0; attempt < LOGIN_POLICY.maxFailures - 1; attempt += 1) {
      registerFailure("ip-1", LOGIN_POLICY, now);
    }
    const later = now + LOGIN_POLICY.windowMs + 1;
    expect(inspectLimit("ip-1", LOGIN_POLICY, later).remaining).toBe(LOGIN_POLICY.maxFailures);
  });

  it("tracks each client independently", () => {
    const now = 1_000_000;
    for (let attempt = 0; attempt < LOGIN_POLICY.maxFailures; attempt += 1) registerFailure("ip-1", LOGIN_POLICY, now);
    expect(inspectLimit("ip-1", LOGIN_POLICY, now).blocked).toBe(true);
    expect(inspectLimit("ip-2", LOGIN_POLICY, now).blocked).toBe(false);
  });

  it("clears a key after a successful login", () => {
    const now = 1_000_000;
    for (let attempt = 0; attempt < LOGIN_POLICY.maxFailures - 1; attempt += 1) {
      registerFailure("ip-1", LOGIN_POLICY, now);
    }
    clearLimit("ip-1");
    expect(inspectLimit("ip-1", LOGIN_POLICY, now).remaining).toBe(LOGIN_POLICY.maxFailures);
  });
});
