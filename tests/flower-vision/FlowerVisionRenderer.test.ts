import { describe, expect, it } from "vitest";
import { DEPTH_BUCKETS } from "../../src/flower-vision/FlowerVisionConstants";
import { depthBucket, projectPoint, rotatePoint } from "../../src/flower-vision/FlowerVisionRenderer";

describe("FlowerVisionRenderer", () => {
  const pose = { yaw: .4, pitch: .2, roll: .1, scale: 1 };
  it("uses an orthogonal rotation and perspective depth", () => {
    const columns = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((point) => rotatePoint(point as [number, number, number], pose));
    columns.forEach((column) => expect(Math.hypot(...column)).toBeCloseTo(1, 12));
    expect(columns[0][0] * columns[1][0] + columns[0][1] * columns[1][1] + columns[0][2] * columns[1][2]).toBeCloseTo(0, 12);
    expect(projectPoint([0, 0, 0], pose, 100, 100).factor).toBe(1);
    expect(projectPoint([0, 0, 1], pose, 100, 100).factor).toBeGreaterThan(projectPoint([0, 0, -1], pose, 100, 100).factor);
  });
  it("keeps depth bucket values in range", () => { expect(depthBucket(-1)).toBe(0); expect(depthBucket(1)).toBe(DEPTH_BUCKETS - 1); expect(depthBucket(99)).toBe(DEPTH_BUCKETS - 1); });
});
