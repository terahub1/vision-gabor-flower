import { describe, expect, it } from "vitest";
import { MAX_FRAME_DT_S } from "../../src/flower-vision/FlowerVisionConstants";
import { createFlowerVisionMotion, flowerVisionPose, updateFlowerVisionMotion } from "../../src/flower-vision/FlowerVisionMotion";

describe("FlowerVisionMotion", () => {
  it("eases into motion and honors the frame time limit", () => {
    let state = createFlowerVisionMotion("B");
    let previous = state.motionFactor;
    for (let frame = 0; frame < 120; frame += 1) { state = updateFlowerVisionMotion(state, 1 / 60); expect(state.motionFactor).toBeGreaterThanOrEqual(previous); expect(state.motionFactor).toBeLessThanOrEqual(1); previous = state.motionFactor; }
    const limited = updateFlowerVisionMotion(createFlowerVisionMotion("B"), 5);
    expect(limited.motionTime).toBeLessThanOrEqual(MAX_FRAME_DT_S);
  });
  it("stops and resumes from the same motion clock", () => {
    let state = createFlowerVisionMotion("B");
    for (let index = 0; index < 240; index += 1) state = updateFlowerVisionMotion(state, 1 / 60);
    state = { ...state, paused: true };
    for (let index = 0; index < 600; index += 1) state = updateFlowerVisionMotion(state, 1 / 60);
    const stoppedAt = state.motionTime;
    expect(state.motionFactor).toBe(0);
    state = updateFlowerVisionMotion(state, 1);
    expect(state.motionTime).toBe(stoppedAt);
    state = { ...state, paused: false };
    state = updateFlowerVisionMotion(state, 1 / 60);
    expect(state.motionTime).toBeGreaterThan(stoppedAt);
  });
  it("settles static mode and bounds pulsing", () => {
    let still = createFlowerVisionMotion("A");
    for (let index = 0; index < 100; index += 1) still = updateFlowerVisionMotion(still, .1);
    expect(still.motionFactor).toBe(0); expect(still.pulseFactor).toBe(0); expect(flowerVisionPose(still).scale).toBe(1);
    let pulse = createFlowerVisionMotion("C");
    for (let index = 0; index < 1000; index += 1) { pulse = updateFlowerVisionMotion(pulse, .02); expect(flowerVisionPose(pulse).scale).toBeGreaterThanOrEqual(.94); expect(flowerVisionPose(pulse).scale).toBeLessThanOrEqual(1.06); }
  });
});
