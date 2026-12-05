import { describe, expect, it } from "vitest";
import { INITIAL_ROLL, INITIAL_YAW, PITCH_AMPLITUDE_RAD, PITCH_CENTER_RAD, PITCH_PERIOD_S, ROLL_SPEED_RAD_PER_S, YAW_SPEED_RAD_PER_S } from "../../src/flower-vision/FlowerVisionConstants";
import { createFlowerVisionMotion, flowerVisionPose, updateFlowerVisionMotion } from "../../src/flower-vision/FlowerVisionMotion";
import { rotatePoint } from "../../src/flower-vision/FlowerVisionRenderer";
import { startCondition, startTimeFor, updateFlowerGaborMotion, visibleFraction, type FlowerGaborCondition } from "../../src/flower-gabor/FlowerGaborMotion";
import { gaborCenter } from "../../src/flower-gabor/FlowerGaborPatch";

const facing = (latitude: number, time: number) => {
  const point = rotatePoint(gaborCenter(latitude, -28.65), {
    yaw: INITIAL_YAW + YAW_SPEED_RAD_PER_S * time,
    pitch: PITCH_CENTER_RAD + PITCH_AMPLITUDE_RAD * Math.sin(2 * Math.PI * time / PITCH_PERIOD_S),
    roll: INITIAL_ROLL + ROLL_SPEED_RAD_PER_S * time,
  });
  const vector = [-point[0], -point[1], 4 - point[2]];
  return (point[0] * vector[0] + point[1] * vector[1] + point[2] * vector[2]) / Math.hypot(...vector);
};

describe("Flower Gabor motion", () => {
  it("starts latitude 20 at zero and centers latitude 80 in a grazing view", () => {
    expect(startTimeFor(20)).toBe(0);
    const start = startTimeFor(80);
    expect(facing(80, start)).toBeGreaterThan(0.40);
    expect(facing(80, start)).toBeLessThan(0.46);
  });

  it("keeps the static sphere pose unchanged", () => {
    let state = startCondition("gabor-static", 20, { flower: createFlowerVisionMotion("A"), speed: 1, speedTarget: 1 });
    const initial = flowerVisionPose(state.flower);
    for (let index = 0; index < 100; index += 1) state = updateFlowerGaborMotion(state, 0.1);
    expect(flowerVisionPose(state.flower)).toEqual(initial);
  });

  it("applies speed smoothly and scales the settled clock rate", () => {
    let slow = startCondition("none-rotating", 20, { flower: createFlowerVisionMotion("B"), speed: 1, speedTarget: 1 });
    let fast = { ...slow, speedTarget: 1.5 };
    const before = fast.speed;
    fast = updateFlowerGaborMotion(fast, 1 / 60);
    expect(fast.speed - before).toBeLessThan(0.2);
    for (let index = 0; index < 800; index += 1) {
      slow = updateFlowerGaborMotion(slow, 0.1);
      fast = updateFlowerGaborMotion(fast, 0.1);
    }
    const slowStart = slow.flower.motionTime;
    const fastStart = fast.flower.motionTime;
    for (let index = 0; index < 100; index += 1) {
      slow = updateFlowerGaborMotion(slow, 0.1);
      fast = updateFlowerGaborMotion(fast, 0.1);
    }
    expect((fast.flower.motionTime - fastStart) / (slow.flower.motionTime - slowStart)).toBeCloseTo(1.5, 2);
  });

  it("shows the center for about 45 percent of an hour at latitude 20", () => {
    expect(visibleFraction(20)).toBeGreaterThan(0.42);
    expect(visibleFraction(20)).toBeLessThan(0.48);
  });

  it("matches FLOWER VISION poses at unit speed", () => {
    const conditions: FlowerGaborCondition[] = ["none-rotating", "gabor-rotating"];
    for (const condition of conditions) {
      let actual = startCondition(condition, 20, { flower: createFlowerVisionMotion("B"), speed: 1, speedTarget: 1 });
      let expected = { ...createFlowerVisionMotion("B"), motionTime: 0 };
      for (let index = 0; index < 240; index += 1) {
        actual = updateFlowerGaborMotion(actual, 1 / 60);
        expected = updateFlowerVisionMotion(expected, 1 / 60);
      }
      const actualPose = flowerVisionPose(actual.flower);
      const expectedPose = flowerVisionPose(expected);
      expect(actualPose.yaw).toBeCloseTo(expectedPose.yaw, 10);
      expect(actualPose.pitch).toBeCloseTo(expectedPose.pitch, 10);
      expect(actualPose.roll).toBeCloseTo(expectedPose.roll, 10);
    }
  });
});
