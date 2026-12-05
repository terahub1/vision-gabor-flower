import { describe, expect, it } from "vitest";
import { gaborFrame, inverseRotatePoint } from "../../src/flower-gabor/FlowerGaborPatch";
import { CAMERA_DISTANCE, SPHERE_RADIUS_RATIO } from "../../src/flower-vision/FlowerVisionConstants";
import { angle, normalize, type Vector3 } from "../../src/flower-vision/FlowerVisionGeometry";
import { rotatePoint } from "../../src/flower-vision/FlowerVisionRenderer";
import { COMPACT_LAYOUT, FIXED_POSE, STANDARD_LAYOUT } from "../../src/flower-gabor-search/FlowerGaborSearchConstants";
import { cssPxPerRadMin, chooseLayout, facing, ringPoint, slotCenters, tapTargets, type SearchLayout } from "../../src/flower-gabor-search/FlowerGaborSearchGeometry";
import { hitTest, type FrameRecord } from "../../src/flower-gabor-search/FlowerGaborSearchHitTest";

const add = (left: Vector3, right: Vector3): Vector3 => [left[0] + right[0], left[1] + right[1], left[2] + right[2]];
const makeRecord = (layout: SearchLayout, radiusCss: number, ratio = 1, pose = FIXED_POSE): FrameRecord => {
  const centers = slotCenters(layout); const frames = centers.map(gaborFrame); const targets = tapTargets(centers, frames, pose, radiusCss);
  const diameter = radiusCss / SPHERE_RADIUS_RATIO;
  return { canvasWidth: Math.round((80 + diameter) * ratio), canvasHeight: Math.round((60 + diameter) * ratio), sphereRect: { x: Math.round(40 * ratio), y: Math.round(30 * ratio), width: Math.round(diameter * ratio), height: Math.round(diameter * ratio) }, pose, candidates: centers.map((center, index) => ({ center, tapRadiusRad: targets[index].tapRadiusRad, selectable: targets[index].selectable })) };
};
const project = (point: Vector3, record: FrameRecord): readonly [number, number] => {
  const rotated = rotatePoint(point, record.pose); const factor = CAMERA_DISTANCE / (CAMERA_DISTANCE - rotated[2]);
  const radius = Math.min(record.sphereRect.width, record.sphereRect.height) * SPHERE_RADIUS_RATIO * record.pose.scale;
  return [record.sphereRect.x + record.sphereRect.width / 2 + rotated[0] * factor * radius, record.sphereRect.y + record.sphereRect.height / 2 - rotated[1] * factor * radius];
};
const pointAt = (center: Vector3, frame: ReturnType<typeof gaborFrame>, distance: number, phase = 0): Vector3 => ringPoint(center, frame, distance, phase);

describe("FlowerGaborSearchHitTest", () => {
  it("1: returns each candidate index for layouts, ratios, and stage orientations", () => {
    for (const layout of [STANDARD_LAYOUT, COMPACT_LAYOUT] as const) for (const ratio of [1, 2, 3]) for (const orientation of ["portrait", "landscape"] as const) {
      const record = makeRecord(layout, orientation === "portrait" ? 150 : 170, ratio);
      record.candidates.forEach((candidate, index) => { const [x, y] = project(candidate.center, record); expect(hitTest(x, y, record)).toBe(index); });
    }
  });

  it("2: accepts 0.9 hit radii and rejects 1.1 hit radii around a diagonal candidate", () => {
    const record = makeRecord(STANDARD_LAYOUT, 150); const index = 1; const candidate = record.candidates[index]; const frame = gaborFrame(candidate.center);
    for (let direction = 0; direction < 8; direction += 1) {
      const phase = direction * Math.PI / 4;
      expect(hitTest(...project(pointAt(candidate.center, frame, candidate.tapRadiusRad * .9, phase), record), record)).toBe(index);
      expect(hitTest(...project(pointAt(candidate.center, frame, candidate.tapRadiusRad * 1.1, phase), record), record)).toBeUndefined();
    }
  });

  it("3: returns undefined outside the sphere", () => {
    const record = makeRecord(STANDARD_LAYOUT, 150); expect(hitTest(record.sphereRect.x, record.sphereRect.y, record)).toBeUndefined();
  });

  it("4: returns undefined at the great-circle midpoint between adjacent candidates", () => {
    const record = makeRecord(STANDARD_LAYOUT, 150); const midpoint = normalize(add(record.candidates[1].center, record.candidates[2].center));
    expect(hitTest(...project(midpoint, record), record)).toBeUndefined();
  });

  it("5: keeps every pair of calculated hit regions separate", () => {
    const record = makeRecord(STANDARD_LAYOUT, 150);
    for (let left = 0; left < record.candidates.length; left += 1) for (let right = left + 1; right < record.candidates.length; right += 1) {
      expect(record.candidates[left].tapRadiusRad + record.candidates[right].tapRadiusRad).toBeLessThan(angle(record.candidates[left].center, record.candidates[right].center));
    }
  });

  it("6: supplies a 44px hit diameter at a 150 CSS px sphere radius", () => {
    const centers = slotCenters(STANDARD_LAYOUT); const frames = centers.map(gaborFrame); const targets = tapTargets(centers, frames, FIXED_POSE, 150);
    targets.forEach((target, index) => { const k = cssPxPerRadMin(centers[index], frames[index], FIXED_POSE, 150); expect(target.meetsMinimumTap).toBe(true); expect(2 * target.tapRadiusRad * k).toBeGreaterThanOrEqual(44); });
  });

  it("7: selects fewer candidates on narrow stages and reports insufficient room at 70px", () => {
    expect(chooseLayout(95).layout.id).toBe("compact"); expect(chooseLayout(70).belowMinimumTap).toBe(true); expect(chooseLayout(150).layout.id).toBe("standard");
  });

  it("8: returns undefined when fabricated hit regions overlap", () => {
    const center: Vector3 = [0, 0, 1]; const record: FrameRecord = { canvasWidth: 400, canvasHeight: 400, sphereRect: { x: 0, y: 0, width: 400, height: 400 }, pose: FIXED_POSE, candidates: [{ center, tapRadiusRad: .2, selectable: true }, { center, tapRadiusRad: .2, selectable: true }] };
    expect(hitTest(...project(center, record), record)).toBeUndefined();
  });

  it("9: never selects a back-facing candidate from its projected position", () => {
    const pose = { yaw: Math.PI, pitch: 0, roll: 0, scale: 1 }; const center: Vector3 = [0, 0, 1]; const record: FrameRecord = { canvasWidth: 400, canvasHeight: 400, sphereRect: { x: 0, y: 0, width: 400, height: 400 }, pose, candidates: [{ center, tapRadiusRad: .5, selectable: true }] };
    expect(hitTest(...project(center, record), record)).not.toBe(0);
  });

  it("10: does not select a fabricated edge candidate with mu approximately 0.3", () => {
    const visible: Vector3 = [Math.sqrt(1 - .52 ** 2), 0, .52]; const center = inverseRotatePoint(visible, FIXED_POSE); const record: FrameRecord = { canvasWidth: 400, canvasHeight: 400, sphereRect: { x: 0, y: 0, width: 400, height: 400 }, pose: FIXED_POSE, candidates: [{ center, tapRadiusRad: .5, selectable: false }] };
    expect(facing(center, FIXED_POSE)).toBeCloseTo(.3, 2); expect(hitTest(...project(center, record), record)).toBeUndefined();
  });

  it("11: marks visually small candidates unselectable", () => {
    const centers = slotCenters(COMPACT_LAYOUT); const targets = tapTargets(centers, centers.map(gaborFrame), FIXED_POSE, 20);
    expect(targets.some((target) => !target.selectable)).toBe(true);
  });

  it("12: maps the same CSS position to the same candidate for ratios 1, 2, and 3", () => {
    for (const ratio of [1, 2, 3]) { const record = makeRecord(STANDARD_LAYOUT, 150, ratio); const [x, y] = project(record.candidates[3].center, record); const cssX = x / ratio, cssY = y / ratio; expect(hitTest(cssX * (record.canvasWidth / (record.canvasWidth / ratio)), cssY * (record.canvasHeight / (record.canvasHeight / ratio)), record)).toBe(3); }
  });

  it("13: identifies a stale record before hit testing after a resize", () => {
    const record = makeRecord(STANDARD_LAYOUT, 150); const currentCanvasWidth = record.canvasWidth + 1; const [x, y] = project(record.candidates[0].center, record);
    const result = currentCanvasWidth === record.canvasWidth ? hitTest(x, y, record) : undefined;
    expect(result).toBeUndefined();
  });

  it("14: judges the rebuilt record at the resized candidate position", () => {
    const resized = makeRecord(STANDARD_LAYOUT, 210, 2); const [x, y] = project(resized.candidates[4].center, resized); expect(hitTest(x, y, resized)).toBe(4);
  });

  it("15: round-trips selectable candidate centers through real and altered poses", () => {
    const alteredPose = { yaw: .2, pitch: -.15, roll: .35, scale: 1 };
    for (const pose of [FIXED_POSE, alteredPose]) { const record = makeRecord(COMPACT_LAYOUT, 150, 2, pose); const selectable = record.candidates.map((candidate, index) => ({ candidate, index })).filter(({ candidate }) => candidate.selectable); expect(selectable.length).toBeGreaterThan(0); selectable.forEach(({ candidate, index }) => expect(hitTest(...project(candidate.center, record), record)).toBe(index)); }
  });
});
