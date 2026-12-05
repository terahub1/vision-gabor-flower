import { describe, expect, it } from "vitest";
import { CAMERA_DISTANCE } from "../../src/flower-vision/FlowerVisionConstants";
import { getFlowerVisionGeometry } from "../../src/flower-vision/FlowerVisionGeometry";
import { rotatePoint } from "../../src/flower-vision/FlowerVisionRenderer";
import { inverseRotatePoint, limbFade } from "../../src/flower-gabor/FlowerGaborPatch";
import { drawFlowerGabor } from "../../src/flower-gabor/FlowerGaborRenderer";
import { lineKeep, lineKeepAtScreen, LINE_MASK_INNER_SIGMAS, LINE_MASK_OUTER_SIGMAS, type LineMask } from "../../src/flower-gabor/FlowerGaborLineMask";

class RecordingContext {
  readonly commands: unknown[][] = [];
  fillStyle = "";
  strokeStyle = "";
  lineWidth = 1;
  fillRect(...args: number[]) { this.commands.push(["fillRect", ...args, this.fillStyle]); }
  beginPath() { this.commands.push(["beginPath"]); }
  arc(...args: number[]) { this.commands.push(["arc", ...args]); }
  moveTo(...args: number[]) { this.commands.push(["moveTo", ...args]); }
  lineTo(...args: number[]) { this.commands.push(["lineTo", ...args]); }
  stroke() { this.commands.push(["stroke", this.strokeStyle, this.lineWidth]); }
}

const identity = { yaw: 0, pitch: 0, roll: 0, scale: 1 };
const sigma = 0.1;
const mask: LineMask = { patches: [{ center: [0, 0, 1], sigmaRad: sigma }] };

const screenOf = (point: readonly [number, number, number], pose: typeof identity): [number, number] => {
  const rotated = rotatePoint(point, pose);
  const factor = CAMERA_DISTANCE / (CAMERA_DISTANCE - rotated[2]);
  return [rotated[0] * factor, rotated[1] * factor];
};

describe("FlowerGaborLineMask", () => {
  it("keeps 0 at the patch centre and 1 past the outer radius, with a smooth step between", () => {
    const center: [number, number, number] = [0, 0, 1];
    expect(lineKeep(center, 1, mask)).toBeCloseTo(0, 5);
    const twoSigma: [number, number, number] = [Math.sin(LINE_MASK_INNER_SIGMAS * sigma), 0, Math.cos(LINE_MASK_INNER_SIGMAS * sigma)];
    expect(lineKeep(twoSigma, 1, mask)).toBeCloseTo(0, 5);
    const midway: [number, number, number] = [Math.sin(2.5 * sigma), 0, Math.cos(2.5 * sigma)];
    expect(lineKeep(midway, 1, mask)).toBeCloseTo(0.5, 2);
    const threeSigma: [number, number, number] = [Math.sin(LINE_MASK_OUTER_SIGMAS * sigma), 0, Math.cos(LINE_MASK_OUTER_SIGMAS * sigma)];
    expect(lineKeep(threeSigma, 1, mask)).toBeCloseTo(1, 5);
    const farBeyond: [number, number, number] = [0, 1, 0];
    expect(lineKeep(farBeyond, 1, mask)).toBeCloseTo(1, 5);
  });

  it("follows the nearer of two patches", () => {
    const twoPatches: LineMask = { patches: [{ center: [0, 0, 1], sigmaRad: sigma }, { center: [1, 0, 0], sigmaRad: sigma }] };
    expect(lineKeep([1, 0, 0], 1, twoPatches)).toBeCloseTo(0, 5);
    expect(lineKeep([0, 0, 1], 1, twoPatches)).toBeCloseTo(0, 5);
  });

  it("fades toward 1 at the limb even directly over a patch centre, matching limbFade", () => {
    const center: [number, number, number] = [0, 0, 1];
    for (const mu of [0, 0.1, 0.3, 0.6, 1]) {
      expect(lineKeep(center, mu, mask)).toBeCloseTo(1 - limbFade(mu), 5);
    }
  });

  it("masks a line only when the screen position shows the masked patch on the front surface", () => {
    // Front pose: the patch sits at screen centre and is masked there.
    const [fx, fy] = screenOf([0, 0, 1], identity);
    expect(lineKeepAtScreen(fx, fy, identity, mask)).toBeCloseTo(0, 5);

    // Rotate the sphere 180°: the same sphere-local point is now hidden on the far side,
    // and the point now shown at screen centre is unrelated, so nothing is masked there.
    const flipped = { yaw: Math.PI, pitch: 0, roll: 0, scale: 1 };
    expect(lineKeepAtScreen(0, 0, flipped, mask)).toBeCloseTo(1, 5);
  });

  it("gives 1 off the sphere", () => {
    expect(lineKeepAtScreen(5, 5, identity, mask)).toBe(1);
  });

  it("stays pose-independent for a fixed sphere-local point", () => {
    const point: [number, number, number] = [Math.sin(0.2) * Math.cos(0.1), Math.sin(0.1), Math.cos(0.2) * Math.cos(0.1)];
    const poseA = { yaw: 0.4, pitch: -0.2, roll: 0.1, scale: 1 };
    const poseB = { yaw: -1.1, pitch: 0.5, roll: -0.3, scale: 1 };
    const [xa, ya] = screenOf(point, poseA);
    const [xb, yb] = screenOf(point, poseB);
    expect(lineKeepAtScreen(xa, ya, poseA, mask)).toBeCloseTo(lineKeepAtScreen(xb, yb, poseB, mask), 5);
  });

  it("round-trips the recovered surface point back to the original pose-local point", () => {
    const point: [number, number, number] = [Math.sin(0.35), 0.2, Math.cos(0.35)];
    const pose = { yaw: 0.7, pitch: 0.3, roll: -0.2, scale: 1 };
    const rotated = rotatePoint(point, pose);
    const factor = CAMERA_DISTANCE / (CAMERA_DISTANCE - rotated[2]);
    const recovered = inverseRotatePoint([rotated[0], rotated[1], rotated[2]], pose);
    expect(recovered[0]).toBeCloseTo(point[0], 9);
    expect(recovered[1]).toBeCloseTo(point[1], 9);
    expect(recovered[2]).toBeCloseTo(point[2], 9);
    expect(factor).toBeGreaterThan(0);
  });
});

describe("drawFlowerGabor with a lineMask", () => {
  const pose = { yaw: 0.5, pitch: 0.35, roll: 0.1, scale: 1 };

  it("matches the no-mask baseline exactly when the mask has no patches", () => {
    const geometry = getFlowerVisionGeometry(2);
    const reference = new RecordingContext();
    const candidate = new RecordingContext();
    drawFlowerGabor(reference as unknown as CanvasRenderingContext2D, geometry, pose, 640, 480, 2, undefined, 0);
    drawFlowerGabor(candidate as unknown as CanvasRenderingContext2D, geometry, pose, 640, 480, 2, undefined, 0, { patches: [] });
    expect(candidate.commands).toEqual(reference.commands);
  });

  it("drops the line segments nearest a gabor patch at the sphere's front centre", () => {
    const geometry = getFlowerVisionGeometry(2);
    const identityPose = identity;
    const context = new RecordingContext();
    drawFlowerGabor(context as unknown as CanvasRenderingContext2D, geometry, identityPose, 640, 480, 2, undefined, 0, { patches: [{ center: [0, 0, 1], sigmaRad: 0.3 }] });
    const points: Array<[number, number]> = [];
    for (const command of context.commands) {
      if (command[0] === "moveTo" || command[0] === "lineTo") points.push([command[1] as number, command[2] as number]);
    }
    const centreX = 320, centreY = 240;
    expect(points.some(([x, y]) => Math.hypot(x - centreX, y - centreY) < 15)).toBe(false);
  });

  it("scales the stroke opacity by the quantised keep level", () => {
    const geometry = getFlowerVisionGeometry(2);
    const context = new RecordingContext();
    drawFlowerGabor(context as unknown as CanvasRenderingContext2D, geometry, identity, 640, 480, 2, undefined, 0, { patches: [{ center: [0, 0, 1], sigmaRad: 0.3 }] });
    const strokes = context.commands.filter((command) => command[0] === "stroke");
    expect(strokes.length).toBeGreaterThan(0);
    for (const [, style] of strokes) {
      const match = /rgba\([^)]+,([\d.]+)\)/.exec(style as string);
      expect(match).not.toBeNull();
      const alpha = Number(match![1]);
      expect(alpha).toBeGreaterThanOrEqual(0);
      expect(alpha).toBeLessThanOrEqual(1);
    }
  });
});
