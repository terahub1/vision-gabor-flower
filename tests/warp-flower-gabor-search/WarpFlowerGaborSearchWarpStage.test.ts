// @ts-expect-error このプロジェクトはNode型定義を依存に含めないが、Vitest実行時はNode上で利用できる。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { warpDecorationParams, warpMotionParams, WARP_STAGE_STYLE } from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchWarpStage";
import { WARP_CHANT_MESSAGE } from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchConstants";
import { speedPxPerSecFromWavelength, wavelengthPxFromRadius } from "../../src/warp-mission/warpMissionCalibration";
import { CURVED_TUNNEL_SPEED_B_UNITS_PER_SEC } from "../../src/warp-gabor-match/CurvedTunnelDecorationRenderer";
import { standardWarpGaborMatchSettings, type WarpGaborMatchSettings } from "../../src/warp-gabor-match/WarpGaborMatchSettings";

/**
 * 宇宙ワープの`WarpGaborMatchModeScreen.ts`内`motionParams()`・`decorationParams()`は
 * exportされていない(importできない)ため、同じ式を独立に再計算してここで比べる
 * （design 3-2：新モードは宇宙ワープのファイルを一切変更しない）。
 */
function expectedMotionAndDecoration(canvasWidth: number, canvasHeight: number, settings: WarpGaborMatchSettings, reducedMotion: boolean) {
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight / 2;
  const shortSide = Math.min(canvasWidth, canvasHeight);
  const radiusPx = shortSide * settings.layerASizeRatio;
  const wavelengthPx = wavelengthPxFromRadius(radiusPx);
  const rawSpeed = speedPxPerSecFromWavelength(wavelengthPx) * settings.layerASpeedScale;
  const speedPxPerSec = reducedMotion ? rawSpeed * 0.15 : rawSpeed;
  const rawSpeedB = CURVED_TUNNEL_SPEED_B_UNITS_PER_SEC * settings.tunnelSpeedScale;
  const speedB = reducedMotion ? rawSpeedB * 0.15 : rawSpeedB;
  return {
    params: { direction: settings.layerADirection, centerX, centerY, stimulusRadiusPx: radiusPx, wavelengthPx, speedPxPerSec, contrast: 1 },
    outerRadiusPx: Math.hypot(centerX, centerY),
    decoration: {
      centerX, centerY, depthPower: settings.depthPower, speedBUnitsPerSec: speedB,
      sectorCount: settings.sectorCount, curveAmplitudeScale: settings.curveAmplitudeScale,
      depthDirection: settings.tunnelDepthDirection, rotationDirection: settings.tunnelRotationDirection,
      reducedMotion,
    },
  };
}

describe("ワープ × Flower × GABOR探し：ワープの動きの式", () => {
  it("matches the standard settings at a sample canvas size, both with and without reduced motion", () => {
    const settings = standardWarpGaborMatchSettings();
    for (const [width, height] of [[1280, 720], [375, 812]] as const) {
      for (const reducedMotion of [false, true]) {
        expect(warpMotionParams(width, height, settings, reducedMotion)).toEqual(expectedMotionAndDecoration(width, height, settings, reducedMotion));
      }
    }
  });

  it("matches a non-standard (rerolled-shaped) settings object too", () => {
    const settings: WarpGaborMatchSettings = {
      ...standardWarpGaborMatchSettings(),
      tunnelSpeedScale: 0.8, depthPower: 1.3, curveAmplitudeScale: 0.5, sectorCount: 20,
      layerASpeedScale: 0.7, layerASizeRatio: 0.22, layerADirection: "looming",
      tunnelDepthDirection: "EXPANDING", tunnelRotationDirection: "right",
    };
    expect(warpMotionParams(900, 600, settings, false)).toEqual(expectedMotionAndDecoration(900, 600, settings, false));
    expect(warpDecorationParams(450, 300, settings, false)).toEqual(expectedMotionAndDecoration(900, 600, settings, false).decoration);
  });

  it("disables text selection and the caret everywhere in the warp stage, except re-enabling selection inside the adjust panel (revision2)", () => {
    expect(WARP_STAGE_STYLE).toMatch(/\.wfgs-warp-stage,\.wfgs-warp-stage \*\{[^}]*user-select:none[^}]*-webkit-user-select:none[^}]*caret-color:transparent/);
    expect(WARP_STAGE_STYLE).toMatch(/\.wfgs-warp-adjust-panel,\.wfgs-warp-adjust-panel \*\{[^}]*user-select:auto/);
  });

  it("defines the chant message exactly as specified, with no effectiveness claims (revision3)", () => {
    expect(WARP_CHANT_MESSAGE).toBe("『目さん、いつもありがとう』と となえながら、赤い 中心を 見ましょう。");
  });

  it("styles the chant message as a one-time fade-in (no repeating/blinking animation), centred near the top", () => {
    expect(WARP_STAGE_STYLE).toMatch(/\.wfgs-warp-chant\{[^}]*opacity:0[^}]*transition:opacity \.5s ease/);
    expect(WARP_STAGE_STYLE).toMatch(/\.wfgs-warp-chant\.wfgs-visible\{opacity:1\}/);
    expect(WARP_STAGE_STYLE).not.toMatch(/\.wfgs-warp-chant[^}]*animation/);
    expect(WARP_STAGE_STYLE).not.toMatch(/@keyframes/);
  });

  it("never mentions improved/restored eyesight in the chant message or the changed source files", () => {
    const forbidden = ["視力が回復", "視力がよく", "視力が良く", "近視が治る"];
    const constantsSource = readFileSync(new URL("../../src/warp-flower-gabor-search/WarpFlowerGaborSearchConstants.ts", import.meta.url), "utf8");
    const warpStageSource = readFileSync(new URL("../../src/warp-flower-gabor-search/WarpFlowerGaborSearchWarpStage.ts", import.meta.url), "utf8");
    for (const phrase of forbidden) {
      expect(WARP_CHANT_MESSAGE).not.toContain(phrase);
      expect(constantsSource).not.toContain(phrase);
      expect(warpStageSource).not.toContain(phrase);
    }
  });
});
