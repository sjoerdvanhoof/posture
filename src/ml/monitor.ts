import type { MonitoringState, PostureClass, PosturePrediction } from "../types";

export interface MonitorOutput { state: MonitoringState; posture: PostureClass; notify: boolean }
export class PostureMonitor {
  private history: PosturePrediction[] = [];
  private poorSince: number | null = null;
  private goodSince: number | null = null;
  private lastNotification = -Infinity;
  private recoveredAt: number | null = null;
  constructor(private poorDelay = 20_000, private cooldown = 600_000) {}
  update(prediction: PosturePrediction): MonitorOutput {
    const now = prediction.capturedAt;
    this.history = [...this.history.filter(item => now - item.capturedAt <= 5_000), prediction];
    const votes = new Map<PostureClass, number>();
    for (const item of this.history) if (item.confidence >= 0.08) votes.set(item.posture, (votes.get(item.posture) ?? 0) + item.confidence);
    const dominant = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "unknown";
    if (dominant === "good") {
      this.poorSince = null; this.goodSince ??= now;
      if (now - this.goodSince >= 5_000) this.recoveredAt ??= now;
      return { state: "good", posture: "good", notify: false };
    }
    this.goodSince = null;
    if (dominant === "unknown") { if (this.poorSince && now - this.poorSince > 3_000) this.poorSince = null; return { state: "unknown", posture: "unknown", notify: false }; }
    this.poorSince ??= now;
    if (now - this.poorSince < this.poorDelay) return { state: "good", posture: dominant, notify: false };
    const recoveredLongEnough = this.recoveredAt !== null && now - this.recoveredAt >= 60_000;
    const notify = now - this.lastNotification >= this.cooldown || recoveredLongEnough;
    if (notify) { this.lastNotification = now; this.recoveredAt = null; }
    return { state: "poor", posture: dominant, notify };
  }
  reset() { this.history = []; this.poorSince = null; this.goodSince = null; }
}
