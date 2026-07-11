import { describe, expect, test } from "bun:test";
import { classify, createProfile } from "./classifier";

const around = (center: number[]) => Array.from({ length: 12 }, (_, sample) => center.map((value, i) => value + ((sample + i) % 3 - 1) * .01));
describe("local classifier", () => {
  const profile = createProfile({ good: around([0, 0, 0, 0]), slouch: around([1, 0, 0, 0]), lean: around([0, 1, 0, 0]), too_close: around([0, 0, 1, 0]) });
  test("selects the nearest calibrated posture", () => { expect(classify([.01, 0, 0, 0], profile).posture).toBe("good"); expect(classify([1, .01, 0, 0], profile).posture).toBe("slouch"); });
  test("returns unknown for an ambiguous sample", () => { expect(classify([.5, .5, .5, .5], profile).posture).toBe("unknown"); });
  test("creates a versioned image-free profile", () => { expect(profile.schemaVersion).toBe(1); expect(profile.modelVersion).toBe("movenet-lightning-v4"); expect(JSON.stringify(profile)).not.toContain("data:image"); });
});
