import { describe, expect, it } from "vitest";
import { projectPoint, rotatePoint } from "../../src/flower-vision/FlowerVisionRenderer";
import { gaborCenter, gaborFrame, gaborSample, inverseRotatePoint, limbFade, screenToSurface } from "../../src/flower-gabor/FlowerGaborPatch";

const nearVector = (actual: readonly number[], expected: readonly number[], tolerance: number) => {
  actual.forEach((value, index) => expect(Math.abs(value - expected[index])).toBeLessThan(tolerance));
};
const expMap = (frame: ReturnType<typeof gaborFrame>, east: number, north: number) => {
  const radius = Math.hypot(east, north);
  const direction = radius === 0 ? [0, 0, 0] as const : [
    (frame.east[0] * east + frame.north[0] * north) / radius,
    (frame.east[1] * east + frame.north[1] * north) / radius,
    (frame.east[2] * east + frame.north[2] * north) / radius,
  ] as const;
  return [
    frame.center[0] * Math.cos(radius) + direction[0] * Math.sin(radius),
    frame.center[1] * Math.cos(radius) + direction[1] * Math.sin(radius),
    frame.center[2] * Math.cos(radius) + direction[2] * Math.sin(radius),
  ] as const;
};

describe("Flower Gabor patch math", () => {
  it("rotates a point and reverses the rotation to within 1e-12", () => {
    const point = [0.31, -0.47, 0.826] as const;
    const length = Math.hypot(...point);
    const normalized = point.map((value) => value / length) as unknown as readonly [number, number, number];
    const pose = { yaw: 0.71, pitch: -0.28, roll: 1.12, scale: 1 };
    nearVector(inverseRotatePoint(rotatePoint(normalized, pose), pose), normalized, 1e-12);
  });

  it("maps projected visible surface points back to their source", () => {
    const pose = { yaw: 0.5, pitch: 0.35, roll: 0.1, scale: 1 };
    const point = gaborCenter(20, -28.65);
    const projected = projectPoint(point, pose, 800, 600);
    const scale = 600 * 0.4;
    const hit = screenToSurface((projected.x - 400) / scale, (300 - projected.y) / scale);
    expect(hit).toBeDefined();
    nearVector(inverseRotatePoint(hit!.point, pose), point, 1e-9);
  });

  it("rejects screen coordinates outside the sphere", () => {
    expect(screenToSurface(3, 3)).toBeUndefined();
  });

  it("has the specified center, envelope edge, and cutoff values", () => {
    const frame = gaborFrame(gaborCenter(20, -28.65));
    const center = gaborSample(frame.center, frame, 0, 1);
    expect(center.alpha).toBe(1);
    expect(center.luminance).toBe(192);
    const edgeAngle = 15 * Math.PI / 180;
    const edgePoint = [
      frame.center[0] * Math.cos(edgeAngle) + frame.north[0] * Math.sin(edgeAngle),
      frame.center[1] * Math.cos(edgeAngle) + frame.north[1] * Math.sin(edgeAngle),
      frame.center[2] * Math.cos(edgeAngle) + frame.north[2] * Math.sin(edgeAngle),
    ] as const;
    expect(gaborSample(edgePoint, frame, 0, 1).alpha).toBeCloseTo(Math.exp(-4.5), 3);
    const outsideAngle = 16 * Math.PI / 180;
    const outside = [
      frame.center[0] * Math.cos(outsideAngle) + frame.north[0] * Math.sin(outsideAngle),
      frame.center[1] * Math.cos(outsideAngle) + frame.north[1] * Math.sin(outsideAngle),
      frame.center[2] * Math.cos(outsideAngle) + frame.north[2] * Math.sin(outsideAngle),
    ] as const;
    expect(gaborSample(outside, frame, 0, 1).alpha).toBe(0);
  });

  it("uses the expected carrier axes for each stripe direction", () => {
    const frame = gaborFrame(gaborCenter(20, -28.65));
    const radius = 2.5 * Math.PI / 180;
    const peak = gaborSample(frame.center, frame, 0, 1).luminance;
    const alongEast = gaborSample(expMap(frame, radius, 0), frame, 0, 1).luminance;
    const alongNorth = gaborSample(expMap(frame, 0, radius), frame, 0, 1).luminance;
    expect(alongEast).toBeLessThan(peak);
    expect(alongNorth).toBeCloseTo(peak, 8);
    expect(gaborSample(expMap(frame, 0, radius), frame, 90, 1).luminance).toBeLessThan(peak);
    expect(gaborSample(expMap(frame, radius / Math.SQRT2, radius / Math.SQRT2), frame, 45, 1).luminance).toBeLessThan(peak);
    expect(gaborSample(expMap(frame, -radius / Math.SQRT2, radius / Math.SQRT2), frame, 135, 1).luminance).toBeLessThan(peak);
  });

  it("fades smoothly at the limb and can be disabled", () => {
    expect(limbFade(0)).toBe(0);
    expect(limbFade(0.3)).toBe(1);
    expect(limbFade(0.6)).toBe(1);
    const values = [0.03, 0.08, 0.15, 0.22, 0.29].map((mu) => limbFade(mu));
    values.forEach((value, index) => { if (index) expect(value).toBeGreaterThan(values[index - 1]); });
    expect(limbFade(0, false)).toBe(1);
  });

  it("places the default center at the designed coordinates", () => {
    nearVector(gaborCenter(20, -28.65), [-0.4504, 0.3429, 0.8244], 0.001);
  });
});
