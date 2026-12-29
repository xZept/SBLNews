import { describe, expect, it } from "vitest";
import {
  extractClientIpFromHeaders,
  hashClientIp,
} from "../src/lib/ai-search/anon-rate-limit";
import { normalizeAiQueryKey } from "../src/lib/ai-search/cache-key";
import { ASK_AI_STARTER_CHIPS } from "../src/lib/ai-search/starter-chips";

describe("Anonymous IP hashing & extraction (Bundle 2)", () => {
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
