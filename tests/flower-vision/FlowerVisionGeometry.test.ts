import { describe, expect, it } from "vitest";
import { angle, getFlowerVisionGeometry } from "../../src/flower-vision/FlowerVisionGeometry";

describe("FlowerVisionGeometry", () => {
  it("creates the requested geodesic counts and caches them", () => {
    for (const [frequency, count, edges] of [[2, 42, 120], [3, 92, 270], [4, 162, 480]] as const) {
      const geometry = getFlowerVisionGeometry(frequency);
      expect(geometry.circleCount).toBe(count);
      expect(geometry.neighbors.reduce((total, values) => total + values.length, 0) / 2).toBe(edges);
      expect(getFlowerVisionGeometry(frequency)).toBe(geometry);
    }
  });
  it("keeps unit centers and circular points at their angular radii", () => {
    const geometry = getFlowerVisionGeometry(3);
    geometry.points.forEach((point, index) => {
      expect(Math.hypot(...point)).toBeCloseTo(1, 12);
      const neighbors = geometry.neighbors[index];
      expect([5, 6]).toContain(neighbors.length);
      for (const neighbor of neighbors) expect(angle(point, geometry.points[neighbor])).toBeGreaterThan(0);
    });
    expect(geometry.neighbors.filter((values) => values.length === 5)).toHaveLength(12);
    geometry.circlePoints.forEach((point, index) => {
      expect(Math.hypot(...point)).toBeCloseTo(1, 12);
      const circle = Math.floor(index / geometry.pointsPerCircle);
      expect(angle(geometry.points[circle], point)).toBeCloseTo(geometry.radii[circle], 12);
    });
  });
  it("keeps neighboring circles close to their shared flower boundary", () => {
    const geometry = getFlowerVisionGeometry(3);
    const errors: number[] = [];
    geometry.neighbors.forEach((neighbors, index) => neighbors.forEach((other) => {
      if (index < other) errors.push(Math.abs(angle(geometry.points[index], geometry.points[other]) - geometry.radii[index]) / geometry.radii[index]);
    }));
    expect(errors.reduce((sum, value) => sum + value, 0) / errors.length).toBeLessThanOrEqual(.08);
    expect(Math.max(...errors)).toBeLessThanOrEqual(.12);
  });
});
