/**
 * 「ワープ × Flower × GABOR探し」専用のランダム再抽選(revision5)。
 * 宇宙ワープの`rerollWarpGaborMatchBackgroundSettings`は「まん中のもようの速さ」
 * (layerASpeedScale)を0.6〜1.0からしか選ばないため、このモードのランダムが使う
 * すべての場面(⚙の「ランダム」ボタン・毎回のワープの始めの選び直し)で、
 * 改訂4で広げた新モード専用の範囲(`WARP_LAYER_A_SPEED_MANUAL_RANGE`、0.3〜1.0・5%刻み)
 * から選び直す。宇宙ワープのファイル(`src/warp-gabor-match/`)は一切変更しない。
 */
import { rerollWarpGaborMatchBackgroundSettings, type WarpGaborMatchSettings } from "../warp-gabor-match/WarpGaborMatchSettings";
import { WARP_LAYER_A_SPEED_MANUAL_RANGE } from "./WarpFlowerGaborSearchConstants";

/** 宇宙ワープの`randomStepValue`と同じ式(そちらはexportされていないため独立に複製)。 */
function randomStepValue(range: { min: number; max: number; step: number }, random: () => number): number {
  const stepCount = Math.max(1, Math.round((range.max - range.min) / range.step));
  const index = Math.min(stepCount, Math.floor(random() * (stepCount + 1)));
  const decimals = Math.max(0, (String(range.step).split(".")[1] ?? "").length);
  return Number((range.min + index * range.step).toFixed(decimals));
}

export function rerollWarpFlowerGaborSearchSettings(
  settings: WarpGaborMatchSettings,
  random: () => number = Math.random,
): WarpGaborMatchSettings {
  return {
    ...rerollWarpGaborMatchBackgroundSettings(settings, random),
    layerASpeedScale: randomStepValue(WARP_LAYER_A_SPEED_MANUAL_RANGE, random),
  };
}
