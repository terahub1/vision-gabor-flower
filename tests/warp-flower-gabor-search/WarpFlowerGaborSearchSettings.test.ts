// @ts-expect-error このプロジェクトはNode型定義を依存に含めないが、Vitest実行時はNode上で利用できる。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rerollWarpFlowerGaborSearchSettings } from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchSettings";
import { WARP_LAYER_A_SPEED_MANUAL_RANGE } from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchConstants";
import { rerollWarpGaborMatchBackgroundSettings, standardWarpGaborMatchSettings, WARP_GABOR_MATCH_SETTING_RANGES } from "../../src/warp-gabor-match/WarpGaborMatchSettings";

describe("ワープ × Flower × GABOR探し：改訂5「まん中のもようの速さ」をランダムでも30%〜100%から選ぶ", () => {
  it("picks layerASpeedScale from all 15 steps of 0.30-1.00 (5% steps), never outside that range", () => {
    const seen = new Set<number>();
    for (let i = 0; i <= 1000; i += 1) {
      const t = i / 1000;
      const result = rerollWarpFlowerGaborSearchSettings(standardWarpGaborMatchSettings(), () => t);
      expect(result.layerASpeedScale).toBeGreaterThanOrEqual(WARP_LAYER_A_SPEED_MANUAL_RANGE.min - 1e-9);
      expect(result.layerASpeedScale).toBeLessThanOrEqual(WARP_LAYER_A_SPEED_MANUAL_RANGE.max + 1e-9);
      seen.add(result.layerASpeedScale);
    }
    const expectedSteps = Array.from({ length: 15 }, (_, i) => Number((0.3 + i * 0.05).toFixed(2)));
    for (const step of expectedSteps) expect(seen.has(step)).toBe(true);
    expect(seen.size).toBe(15);
  });

  it("leaves every field other than layerASpeedScale identical to the warp-gabor-match reroll, given the same random sequence", () => {
    const sequence = [0.1, 0.9, 0.2, 0.8, 0.4, 0.05, 0.6, 0.95, 0.3];
    let index = 0;
    const random = () => sequence[index++ % sequence.length];
    const base = standardWarpGaborMatchSettings();
    index = 0;
    const expected = rerollWarpGaborMatchBackgroundSettings(base, random);
    index = 0;
    const actual = rerollWarpFlowerGaborSearchSettings(base, random);
    expect(actual.tunnelSpeedScale).toBe(expected.tunnelSpeedScale);
    expect(actual.depthPower).toBe(expected.depthPower);
    expect(actual.curveAmplitudeScale).toBe(expected.curveAmplitudeScale);
    expect(actual.sectorCount).toBe(expected.sectorCount);
    expect(actual.layerASizeRatio).toBe(expected.layerASizeRatio);
    expect(actual.tunnelDepthDirection).toBe(expected.tunnelDepthDirection);
    expect(actual.tunnelRotationDirection).toBe(expected.tunnelRotationDirection);
    expect(actual.layerADirection).toBe(expected.layerADirection);
  });

  it("confirms the warp-gabor-match reroll alone never goes below 0.6 (why revision5's own range override is needed)", () => {
    for (let i = 0; i <= 50; i += 1) {
      const t = i / 50;
      const result = rerollWarpGaborMatchBackgroundSettings(standardWarpGaborMatchSettings(), () => t);
      expect(result.layerASpeedScale).toBeGreaterThanOrEqual(WARP_GABOR_MATCH_SETTING_RANGES.layerASpeedScale.min);
    }
  });

  it("is the function actually wired into both the adjust panel's random button and the warp stage's per-warp reroll (source check)", () => {
    const adjustPanelSource = readFileSync(new URL("../../src/warp-flower-gabor-search/WarpFlowerGaborSearchAdjustPanel.ts", import.meta.url), "utf8");
    const warpStageSource = readFileSync(new URL("../../src/warp-flower-gabor-search/WarpFlowerGaborSearchWarpStage.ts", import.meta.url), "utf8");
    expect(adjustPanelSource).toMatch(/rerollWarpFlowerGaborSearchSettings/);
    expect(adjustPanelSource).not.toMatch(/rerollWarpGaborMatchBackgroundSettings/);
    expect(warpStageSource).toMatch(/rerollWarpFlowerGaborSearchSettings/);
    expect(warpStageSource).not.toMatch(/rerollWarpGaborMatchBackgroundSettings/);
  });

  it("never touches the warp-gabor-match file itself (no diff expected; this just re-confirms the random range it defines is unchanged)", () => {
    expect(WARP_GABOR_MATCH_SETTING_RANGES.layerASpeedScale).toEqual({ min: 0.6, max: 1, step: 0.05 });
  });
});
