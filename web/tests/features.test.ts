import { afterEach, describe, expect, it, vi } from "vitest";
import { isSocialFeaturesEnabled } from "../src/lib/features";

describe("Typed feature flags (NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults to false when unset or non-true", () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES", "");
    expect(isSocialFeaturesEnabled()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES", "false");
    expect(isSocialFeaturesEnabled()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES", "1");
    expect(isSocialFeaturesEnabled()).toBe(false);
  });

  it("returns true only when explicitly set to 'true' (case-insensitive)", () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES", "true");
    expect(isSocialFeaturesEnabled()).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_ENABLE_SOCIAL_FEATURES", " TRUE ");
    expect(isSocialFeaturesEnabled()).toBe(true);
  });
});
