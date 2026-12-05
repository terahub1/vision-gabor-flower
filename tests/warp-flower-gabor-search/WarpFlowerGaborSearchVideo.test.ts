import { describe, expect, it } from "vitest";
import {
  nextDragStep, pickMistakeRounds, pickWrongCandidate, VIDEO_DRAG_MAX_DEG_PER_S, VIDEO_DRAG_RAMP_S,
  VIDEO_FOCUS_MAX_S, VIDEO_FOCUS_TOLERANCE_DEG, type VideoCandidateFacing,
} from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchVideo";
import { CANDIDATE_SIGMA_DEG } from "../../src/flower-gabor-search2/FlowerGaborSearch2Constants";

function sequence(values: number[]): () => number {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

describe("ワープ × Flower × GABOR探し 動画モード：純粋関数", () => {
  it("pickMistakeRounds: picks 0, 1 or 2 non-overlapping rounds between 1 and 10, and each count is reachable", () => {
    expect(pickMistakeRounds(sequence([0]))).toEqual([]);
    const one = pickMistakeRounds(sequence([0.4, 0.5]));
    expect(one).toHaveLength(1);
    expect(one[0]).toBeGreaterThanOrEqual(1);
    expect(one[0]).toBeLessThanOrEqual(10);
    const two = pickMistakeRounds(sequence([0.7, 0.1, 0.9]));
    expect(two).toHaveLength(2);
    expect(new Set(two).size).toBe(2);
    for (const round of two) { expect(round).toBeGreaterThanOrEqual(1); expect(round).toBeLessThanOrEqual(10); }
    // 乱数を変えて、何度やっても0・1・2のどれかしか出ないこと。
    for (let trial = 0; trial < 50; trial++) {
      const result = pickMistakeRounds(() => Math.random());
      expect([0, 1, 2]).toContain(result.length);
      expect(new Set(result).size).toBe(result.length);
    }
  });

  it("pickWrongCandidate: only returns a selectable, non-correct candidate, preferring ones closest to the centre", () => {
    const candidates: VideoCandidateFacing[] = [
      { index: 0, facingDeg: 0, selectable: true }, // 正解
      { index: 1, facingDeg: 50, selectable: true },
      { index: 2, facingDeg: 10, selectable: true },
      { index: 3, facingDeg: 20, selectable: true },
      { index: 4, facingDeg: 5, selectable: false }, // 近いが選べない
      { index: 5, facingDeg: 90, selectable: true },
    ];
    // 正面に近い順(facingDeg昇順)の上位3つはindex 2(10°)・3(20°)・1(50°)。4は近いがselectable:falseなので除外、
    // 5(90°)は上位3つより遠いので除外される。
    const seen = new Set<number>();
    for (let i = 0; i < 20; i++) {
      const picked = pickWrongCandidate(candidates, 0, () => i / 20);
      expect(picked).not.toBe(0);
      expect([1, 2, 3]).toContain(picked);
      seen.add(picked);
    }
    expect(seen).toEqual(new Set([1, 2, 3]));
    // フォールバック：selectableが正解しかなければ、正解以外のどれかを返す。
    const onlyCorrectSelectable: VideoCandidateFacing[] = [
      { index: 0, facingDeg: 0, selectable: true },
      { index: 1, facingDeg: 10, selectable: false },
      { index: 2, facingDeg: 20, selectable: false },
    ];
    expect(pickWrongCandidate(onlyCorrectSelectable, 0)).not.toBe(0);
  });

  it("nextDragStep: never exceeds the 15deg/s cap, ramps speed over VIDEO_DRAG_RAMP_S, and settles once the offset reaches zero", () => {
    let speed = 0;
    const target = { x: 60, y: 0 };
    let remaining = { ...target };
    const dt = 1 / 60;
    let elapsedToMaxSpeed: number | undefined;
    for (let t = 0; t < 10; t += dt) {
      const step = nextDragStep(remaining, speed, dt);
      expect(step.speed).toBeLessThanOrEqual(VIDEO_DRAG_MAX_DEG_PER_S + 1e-9);
      expect(Math.hypot(step.dx, step.dy)).toBeLessThanOrEqual(step.speed * dt + 1e-9);
      speed = step.speed;
      remaining = { x: remaining.x - step.dx, y: remaining.y - step.dy };
      if (elapsedToMaxSpeed === undefined && speed >= VIDEO_DRAG_MAX_DEG_PER_S - 1e-6) elapsedToMaxSpeed = t + dt;
      if (Math.hypot(remaining.x, remaining.y) < 1e-6) break;
    }
    expect(elapsedToMaxSpeed).toBeDefined();
    expect(elapsedToMaxSpeed!).toBeLessThanOrEqual(VIDEO_DRAG_RAMP_S + dt);
    expect(Math.hypot(remaining.x, remaining.y)).toBeLessThan(1e-3);
  });

  it("nextDragStep: closing a 60deg offset reaches within 10deg inside the 6s focus budget", () => {
    let speed = 0;
    let remaining = { x: 60, y: 0 };
    const dt = 1 / 60;
    let withinToleranceAt: number | undefined;
    for (let t = 0; t < VIDEO_FOCUS_MAX_S; t += dt) {
      const distance = Math.hypot(remaining.x, remaining.y);
      if (distance <= VIDEO_FOCUS_TOLERANCE_DEG) { withinToleranceAt = t; break; }
      const step = nextDragStep(remaining, speed, dt);
      speed = step.speed;
      remaining = { x: remaining.x - step.dx, y: remaining.y - step.dy };
    }
    expect(withinToleranceAt).toBeDefined();
    expect(withinToleranceAt!).toBeLessThanOrEqual(VIDEO_FOCUS_MAX_S);
  });

  it("safety: at the 15deg/s drag cap, the finest stripes stay under 3 per second", () => {
    const finestWavelengthDeg = 0.9 * CANDIDATE_SIGMA_DEG;
    const stripesPerSecond = VIDEO_DRAG_MAX_DEG_PER_S / finestWavelengthDeg;
    expect(stripesPerSecond).toBeLessThan(3);
  });
});
