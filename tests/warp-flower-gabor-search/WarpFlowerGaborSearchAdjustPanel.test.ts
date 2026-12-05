import { describe, expect, it } from "vitest";
import { bindWarpFlowerGaborSearchAdjustPanel } from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchAdjustPanel";
import { WARP_LAYER_A_SPEED_MANUAL_RANGE } from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchConstants";
import { standardWarpGaborMatchSettings, WARP_GABOR_MATCH_SETTING_RANGES, type WarpGaborMatchSettings } from "../../src/warp-gabor-match/WarpGaborMatchSettings";

/**
 * このプロジェクトのvitestはenvironment:node(DOM無し)のため、`bindWarpFlowerGaborSearchAdjustPanel`が
 * 使う最小限のDOM(querySelector・input/select/button要素)を自前のスタブで用意する。
 */
class FakeElement {
  min = ""; max = "" ; step = ""; value = ""; textContent = ""; hidden = false;
  private listeners: Record<string, Array<() => void>> = {};
  addEventListener(type: string, callback: () => void): void { (this.listeners[type] ??= []).push(callback); }
  dispatch(type: string): void { (this.listeners[type] ?? []).forEach((callback) => callback()); }
}

const SELECTORS = [
  ".wfgs-set-tunnelspeed", ".wfgs-set-depth", ".wfgs-set-curve", ".wfgs-set-sector",
  ".wfgs-set-layeraspeed", ".wfgs-set-layerasize",
  ".wfgs-set-depth-direction", ".wfgs-set-rotation-direction", ".wfgs-set-layera-direction",
  ".wfgs-set-tunnelspeed-value", ".wfgs-set-depth-value", ".wfgs-set-curve-value", ".wfgs-set-sector-value",
  ".wfgs-set-layeraspeed-value", ".wfgs-set-layerasize-value",
  ".wfgs-set-condition", ".wfgs-random-mode-note",
  ".wfgs-set-random", ".wfgs-set-reset", ".wfgs-adjust-close",
];

function buildFakeRoot(): { root: ParentNode; elements: Map<string, FakeElement> } {
  const elements = new Map(SELECTORS.map((selector) => [selector, new FakeElement()]));
  const root = { querySelector: (selector: string) => elements.get(selector) ?? null } as unknown as ParentNode;
  return { root, elements };
}

describe("ワープ × Flower × GABOR探し：⚙パネルの「まん中のもようの速さ」範囲(revision4)", () => {
  it("defines a mode-only manual range of 30%-100% in 5% steps, without touching the warp-gabor-match random range", () => {
    expect(WARP_LAYER_A_SPEED_MANUAL_RANGE).toEqual({ min: 0.3, max: 1, step: 0.05 });
    expect(WARP_GABOR_MATCH_SETTING_RANGES.layerASpeedScale).toEqual({ min: 0.6, max: 1, step: 0.05 });
  });

  it("binds the layer-A speed slider to the wider manual range (0.3-1.0), not the standard 0.6-1.0 range", () => {
    const { root, elements } = buildFakeRoot();
    let settings: WarpGaborMatchSettings = standardWarpGaborMatchSettings();
    bindWarpFlowerGaborSearchAdjustPanel(root, { getSettings: () => settings, setSettings: (next) => { settings = next; }, onClose: () => {} });
    const slider = elements.get(".wfgs-set-layeraspeed")!;
    expect(slider.min).toBe("0.3");
    expect(slider.max).toBe("1");
    expect(slider.step).toBe("0.05");
  });

  it("lets the user manually pick 0.3 (turning random mode off); the random reroll (revision5) also picks from 0.3-1.0, sometimes below 0.6", () => {
    const { root, elements } = buildFakeRoot();
    let settings: WarpGaborMatchSettings = { ...standardWarpGaborMatchSettings(), randomModeEnabled: true };
    bindWarpFlowerGaborSearchAdjustPanel(root, { getSettings: () => settings, setSettings: (next) => { settings = next; }, onClose: () => {} });
    const slider = elements.get(".wfgs-set-layeraspeed")!;
    slider.value = "0.3";
    slider.dispatch("input");
    expect(settings.layerASpeedScale).toBe(0.3);
    expect(settings.randomModeEnabled).toBe(false);

    const randomButton = elements.get(".wfgs-set-random")!;
    let sawBelow60Percent = false;
    for (let i = 0; i < 200; i += 1) {
      randomButton.dispatch("click");
      expect(settings.layerASpeedScale).toBeGreaterThanOrEqual(WARP_LAYER_A_SPEED_MANUAL_RANGE.min);
      expect(settings.layerASpeedScale).toBeLessThanOrEqual(WARP_LAYER_A_SPEED_MANUAL_RANGE.max);
      expect(settings.randomModeEnabled).toBe(true);
      if (settings.layerASpeedScale < WARP_GABOR_MATCH_SETTING_RANGES.layerASpeedScale.min) sawBelow60Percent = true;
    }
    // revision5：ランダムでも30%〜55%が選ばれることがある(60%未満になることがある)。
    expect(sawBelow60Percent).toBe(true);
  });

  it("resets to the standard 100% value (and turns random mode off) via the reset button", () => {
    const { root, elements } = buildFakeRoot();
    let settings: WarpGaborMatchSettings = { ...standardWarpGaborMatchSettings(), layerASpeedScale: 0.3, randomModeEnabled: false };
    bindWarpFlowerGaborSearchAdjustPanel(root, { getSettings: () => settings, setSettings: (next) => { settings = next; }, onClose: () => {} });
    elements.get(".wfgs-set-reset")!.dispatch("click");
    expect(settings.layerASpeedScale).toBe(1);
    expect(settings.randomModeEnabled).toBe(false);
  });
});
