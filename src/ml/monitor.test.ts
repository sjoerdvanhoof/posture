import { describe, expect, test } from "bun:test";
import { PostureMonitor } from "./monitor";
import type { PostureClass } from "../types";
const prediction = (posture: PostureClass, capturedAt: number) => ({ posture, capturedAt, confidence: .95, personVisible: posture !== "unknown" });
describe("posture monitor", () => {
  test("does not react to a brief poor sample", () => { const m = new PostureMonitor(20_000); expect(m.update(prediction("slouch", 0)).state).toBe("good"); expect(m.update(prediction("good", 2_000)).state).toBe("good"); });
  test("requires sustained poor posture and notifies once", () => { const m = new PostureMonitor(20_000); m.update(prediction("slouch", 1)); expect(m.update(prediction("slouch", 20_002))).toEqual({ state: "poor", posture: "slouch", notify: true }); expect(m.update(prediction("slouch", 21_000)).notify).toBe(false); });
  test("unknown is neutral", () => { const m = new PostureMonitor(); expect(m.update(prediction("unknown", 1)).state).toBe("unknown"); });
  test("reset clears a pending bad interval", () => { const m = new PostureMonitor(20_000); m.update(prediction("lean", 1)); m.reset(); expect(m.update(prediction("lean", 21_000)).state).toBe("good"); });
});
