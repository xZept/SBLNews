import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractClientIpFromHeaders,
  hashClientIp,
} from "../src/lib/ai-search/anon-rate-limit";
import { normalizeAiQueryKey } from "../src/lib/ai-search/cache-key";
import { ASK_AI_STARTER_CHIPS } from "../src/lib/ai-search/starter-chips";

describe("Anonymous IP hashing & extraction (Bundle 2)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("extracts client IP safely from Vercel/proxy headers with unknown-anon fallback", () => {
    expect(
      extractClientIpFromHeaders(
        new Headers({ "x-vercel-forwarded-for": "203.0.113.10, 10.0.0.1" })
      )
    ).toBe("203.0.113.10");

    expect(
      extractClientIpFromHeaders(new Headers({ "x-real-ip": "198.51.100.7" }))
    ).toBe("198.51.100.7");

    expect(
      extractClientIpFromHeaders(
        new Headers({ "x-forwarded-for": "192.0.2.42, 172.16.0.1" })
      )
    ).toBe("192.0.2.42");

    expect(extractClientIpFromHeaders(new Headers())).toBe("unknown-anon");
  });

  it("produces deterministic 64-char salted SHA-256 hashes without leaking raw IP", async () => {
    const hash1 = await hashClientIp("203.0.113.10", "salt-alpha-12345");
    const hash2 = await hashClientIp("203.0.113.10", "salt-alpha-12345");
    const hashDifferentSalt = await hashClientIp(
      "203.0.113.10",
      "salt-beta-99999"
    );

    expect(hash1).toMatch(/^[a-f0-9]{64}$/);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hashDifferentSalt);
    expect(hash1).not.toContain("203.0.113.10");
  });

  it("rejects in production when AI_RATE_LIMIT_SALT is unset even if SUPABASE_SERVICE_ROLE_KEY is set", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_RATE_LIMIT_SALT", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key-1234567890");

    await expect(hashClientIp("203.0.113.10")).rejects.toThrow(
      /AI_RATE_LIMIT_SALT/
    );
  });

  it("hashes in production when AI_RATE_LIMIT_SALT is set with length >= 8", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_RATE_LIMIT_SALT", "prod-salt-123456");

    const hash = await hashClientIp("203.0.113.10");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("uses the dev/test fallback outside production when AI_RATE_LIMIT_SALT is unset", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("AI_RATE_LIMIT_SALT", "");

    const hash = await hashClientIp("203.0.113.10");
    const expected = await hashClientIp(
      "203.0.113.10",
      "sblnews-dev-anon-rate-limit-salt"
    );
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe(expected);
  });
});

describe("Starter chips cache-key parity", () => {
  it("defines 4 practical starter chips whose normalized keys match variant casing/punctuation", async () => {
    expect(ASK_AI_STARTER_CHIPS).toHaveLength(4);

    for (const chip of ASK_AI_STARTER_CHIPS) {
      const canonical = await normalizeAiQueryKey({ q: chip.query });
      const variant = await normalizeAiQueryKey({
        q: `  ${chip.query.toUpperCase()}!! `,
      });
      expect(canonical.cacheKey).toBe(variant.cacheKey);
      expect(canonical.cacheKey).toMatch(/^[a-f0-9]{64}$/);
    }
  });
});
