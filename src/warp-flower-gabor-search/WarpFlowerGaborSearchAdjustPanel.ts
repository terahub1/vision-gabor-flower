/**
 * ワープの⚙「動きを調整」パネル。宇宙ワープ(`WarpGaborMatchModeScreen.ts`)のADJUST_PANEL_HTML・
 * bindAdjustPanel・describeDepthPower・describeCurveAmplitudeと同じ中身を、UFOの項目(球が逃げる
 * シーンの背景の回転)と設定の保存(WarpGaborMatchSettingsRepository)を除いて独立に持つ
 * （design 3：宇宙ワープのファイルは一切変更しない）。
 */
import {
  standardWarpGaborMatchSettings, conditionLabelFor,
  WARP_GABOR_MATCH_SETTING_RANGES, type WarpGaborMatchSettings,
} from "../warp-gabor-match/WarpGaborMatchSettings";
import { RANDOM_MODE_NOTICE, WARP_LAYER_A_SPEED_MANUAL_RANGE } from "./WarpFlowerGaborSearchConstants";
import { rerollWarpFlowerGaborSearchSettings } from "./WarpFlowerGaborSearchSettings";

export function describeDepthPower(depthPower: number): string {
  const label = depthPower < 0.95 ? "弱い" : depthPower > 1.05 ? "強い" : "標準";
  return `${label}（${depthPower.toFixed(1)}）`;
}

export function describeCurveAmplitude(curveAmplitudeScale: number): string {
  if (curveAmplitudeScale <= 0.05) return "まっすぐ（0.0）";
  const label = curveAmplitudeScale < 0.95 ? "弱い" : curveAmplitudeScale > 1.05 ? "強い" : "標準";
  return `${label}（${curveAmplitudeScale.toFixed(1)}）`;
}

export const ADJUST_PANEL_HTML = `
  <div class="wfgs-adjust-scroll">
    <h2>動きを調整</h2>
    <p class="wfgs-adjust-paused-note">調整中：タイマー停止</p>
    <p class="wfgs-random-mode-note" hidden>${RANDOM_MODE_NOTICE}</p>
    <label>トンネルの速さ <output class="wfgs-set-tunnelspeed-value"></output><input class="wfgs-set-tunnelspeed" type="range"></label>
    <label>トンネルの奥行き <output class="wfgs-set-depth-value"></output><input class="wfgs-set-depth" type="range"></label>
    <label>トンネルの曲がり具合 <output class="wfgs-set-curve-value"></output><input class="wfgs-set-curve" type="range"></label>
    <label>トンネルの進み方
      <select class="wfgs-set-depth-direction">
        <option value="CONTRACTING">奥へ進む</option>
        <option value="EXPANDING">手前へ迫る</option>
      </select>
    </label>
    <label>トンネルの回る向き
      <select class="wfgs-set-rotation-direction">
        <option value="left">左</option>
        <option value="right">右</option>
      </select>
    </label>
    <label>もようの細かさ <output class="wfgs-set-sector-value"></output><input class="wfgs-set-sector" type="range"></label>
    <label>まん中のもようの速さ <output class="wfgs-set-layeraspeed-value"></output><input class="wfgs-set-layeraspeed" type="range"></label>
    <label>まん中のもようの大きさ <output class="wfgs-set-layerasize-value"></output><input class="wfgs-set-layerasize" type="range"></label>
    <label>まん中のもようの動き
      <select class="wfgs-set-layera-direction">
        <option value="receding">外から内へ</option>
        <option value="looming">内から外へ</option>
      </select>
    </label>
    <p>いまの設定：<strong class="wfgs-set-condition"></strong></p>
  </div>
  <div class="wfgs-adjust-actions">
    <button type="button" class="wfgs-set-random">ランダム</button>
    <button type="button" class="wfgs-set-reset">標準設定に戻す</button>
    <button type="button" class="wfgs-adjust-close">とじる</button>
  </div>
`;

export interface AdjustPanelBinding {
  getSettings: () => WarpGaborMatchSettings;
  setSettings: (next: WarpGaborMatchSettings) => void;
  onClose: () => void;
}

export function bindWarpFlowerGaborSearchAdjustPanel(root: ParentNode, binding: AdjustPanelBinding): { render: () => void } {
  const bindings = [
    [root.querySelector<HTMLInputElement>(".wfgs-set-tunnelspeed")!, "tunnelSpeedScale", WARP_GABOR_MATCH_SETTING_RANGES.tunnelSpeedScale],
    [root.querySelector<HTMLInputElement>(".wfgs-set-depth")!, "depthPower", WARP_GABOR_MATCH_SETTING_RANGES.depthPower],
    [root.querySelector<HTMLInputElement>(".wfgs-set-curve")!, "curveAmplitudeScale", WARP_GABOR_MATCH_SETTING_RANGES.curveAmplitudeScale],
    [root.querySelector<HTMLInputElement>(".wfgs-set-sector")!, "sectorCount", WARP_GABOR_MATCH_SETTING_RANGES.sectorCount],
    [root.querySelector<HTMLInputElement>(".wfgs-set-layeraspeed")!, "layerASpeedScale", WARP_LAYER_A_SPEED_MANUAL_RANGE],
    [root.querySelector<HTMLInputElement>(".wfgs-set-layerasize")!, "layerASizeRatio", WARP_GABOR_MATCH_SETTING_RANGES.layerASizeRatio],
  ] as const;
  for (const [input, , range] of bindings) {
    input.min = String(range.min); input.max = String(range.max); input.step = String(range.step);
  }
  const depthDirectionSelect = root.querySelector<HTMLSelectElement>(".wfgs-set-depth-direction")!;
  const rotationDirectionSelect = root.querySelector<HTMLSelectElement>(".wfgs-set-rotation-direction")!;
  const layerADirectionSelect = root.querySelector<HTMLSelectElement>(".wfgs-set-layera-direction")!;

  function render(): void {
    const settings = binding.getSettings();
    for (const [input, key] of bindings) input.value = String(settings[key]);
    root.querySelector<HTMLOutputElement>(".wfgs-set-tunnelspeed-value")!.value = `${Math.round(settings.tunnelSpeedScale * 100)}%`;
    root.querySelector<HTMLOutputElement>(".wfgs-set-depth-value")!.value = describeDepthPower(settings.depthPower);
    root.querySelector<HTMLOutputElement>(".wfgs-set-curve-value")!.value = describeCurveAmplitude(settings.curveAmplitudeScale);
    root.querySelector<HTMLOutputElement>(".wfgs-set-sector-value")!.value = `${settings.sectorCount}個`;
    root.querySelector<HTMLOutputElement>(".wfgs-set-layeraspeed-value")!.value = `${Math.round(settings.layerASpeedScale * 100)}%`;
    root.querySelector<HTMLOutputElement>(".wfgs-set-layerasize-value")!.value = `${Math.round(settings.layerASizeRatio * 100)}%`;
    depthDirectionSelect.value = settings.tunnelDepthDirection;
    rotationDirectionSelect.value = settings.tunnelRotationDirection;
    layerADirectionSelect.value = settings.layerADirection;
    root.querySelector<HTMLElement>(".wfgs-set-condition")!.textContent = conditionLabelFor(settings) === "standard" ? "標準" : "カスタム";
    root.querySelector<HTMLElement>(".wfgs-random-mode-note")!.hidden = !settings.randomModeEnabled;
  }

  for (const [input, key] of bindings) input.addEventListener("input", () => {
    binding.setSettings({ ...binding.getSettings(), [key]: Number(input.value), randomModeEnabled: false });
    render();
  });
  depthDirectionSelect.addEventListener("change", () => {
    binding.setSettings({ ...binding.getSettings(), tunnelDepthDirection: depthDirectionSelect.value as WarpGaborMatchSettings["tunnelDepthDirection"], randomModeEnabled: false });
    render();
  });
  rotationDirectionSelect.addEventListener("change", () => {
    binding.setSettings({ ...binding.getSettings(), tunnelRotationDirection: rotationDirectionSelect.value as WarpGaborMatchSettings["tunnelRotationDirection"], randomModeEnabled: false });
    render();
  });
  layerADirectionSelect.addEventListener("change", () => {
    binding.setSettings({ ...binding.getSettings(), layerADirection: layerADirectionSelect.value as WarpGaborMatchSettings["layerADirection"], randomModeEnabled: false });
    render();
  });
  root.querySelector<HTMLButtonElement>(".wfgs-set-random")!.addEventListener("click", () => {
    binding.setSettings({ ...rerollWarpFlowerGaborSearchSettings(binding.getSettings()), randomModeEnabled: true });
    render();
  });
  root.querySelector<HTMLButtonElement>(".wfgs-set-reset")!.addEventListener("click", () => {
    binding.setSettings(standardWarpGaborMatchSettings());
    render();
  });
  root.querySelector<HTMLButtonElement>(".wfgs-adjust-close")!.addEventListener("click", () => binding.onClose());
  render();
  return { render };
}
