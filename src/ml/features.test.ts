import { describe, expect, test } from "bun:test";
import { extractFeatures, poseVisible, type Landmark } from "./features";

const pose = (scale = 1, dx = 0, dy = 0): Landmark[] => [
  ["nose", 100, 60], ["left_eye", 92, 54], ["right_eye", 108, 54], ["left_ear", 85, 60], ["right_ear", 115, 60],
  ["left_shoulder", 70, 110], ["right_shoulder", 130, 110], ["left_elbow", 55, 160], ["right_elbow", 145, 160], ["left_hip", 80, 205], ["right_hip", 120, 205],
].map(([name, x, y]) => ({ name: String(name), x: Number(x) * scale + dx, y: Number(y) * scale + dy, score: .98 }));

describe("pose features", () => {
  test("requires the head and shoulders", () => { expect(poseVisible(pose())).toBe(true); expect(poseVisible(pose().filter(p => p.name !== "nose"))).toBe(false); });
  test("is invariant to translation and scale except explicit camera scale", () => { const a = extractFeatures(pose())!; const b = extractFeatures(pose(2, 80, -20))!; expect(a.slice(0, -1)).toEqual(b.slice(0, -1)); expect(b.at(-1)).toBeCloseTo(2 * a.at(-1)!, 8); });
  test("rejects impossibly small shoulder spans", () => { expect(extractFeatures(pose(.1))).toBeNull(); });
});
