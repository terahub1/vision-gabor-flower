/**
 * 「ガボールを探せ！」の⚙「動きを調整」パネル（revision1セクション2）で変更できる設定値。
 *
 * Layer B（曲がったトンネル）とLayer A（研究参考の収縮刺激そのもの）を、それぞれ独立した
 * フィールドとして分離して持つ。速度換算・描画パラメータへの反映は
 * `WarpGaborMatchModeScreen.ts`側で完全に別計算として行い、この設定オブジェクト自体は
 * 単なる値の入れ物であり、Layer AとLayer Bの計算を混ぜない（revision1「重要」節準拠）。
 *
 * 各レンジは、既存の`warp-mission`で安全性の検討済みの範囲（温度周波数3Hz未満、
 * 刺激半径は画面短辺の20〜30%）と同じ数値をこのモード専用の定数として独立に複製している
 * （`warp-mission`側の値・状態を直接importして共有すると「設定値・計算を混ぜる」ことになるため、
 * 安全な数値だけを踏襲し、モジュールとしては完全に分離する）。
 */

import type { UfoBackgroundRotationLevel } from "./UfoEscapeBackgroundRenderer";
import type { TunnelDepthDirection, TunnelRotationDirection } from "./CurvedTunnelDecorationRenderer";
import type { MotionDirection } from "../warp-mission/RecedingMotionRenderer";

export interface WarpGaborMatchSettings {
  id: "current";
  /** Layer B: トンネルの収縮速度。CURVED_TUNNEL_SPEED_B_UNITS_PER_SECに乗じる係数。 */
  tunnelSpeedScale: number;
  /** Layer B: 奥行き圧縮の強さ。1.0が標準の透視投影。 */
  depthPower: number;
  /** Layer B: 曲がり具合。1.0が標準、0で直進トンネルと同じになる。 */
  curveAmplitudeScale: number;
  /** Layer B: 市松模様の角度分割数(模様の細かさ)。 */
  sectorCount: number;
  /**
   * Layer B: 奥行きの進行方向(depth-rotation実装依頼書)。CONTRACTING(既定)＝画面上で
   * 模様が外側から中心へ収縮する＝研究文脈のreceding(奥へ進む)。EXPANDING＝中心から
   * 外側へ拡大する＝looming(手前へ迫る)。回転方向(tunnelRotationDirection)とは独立。
   */
  tunnelDepthDirection: TunnelDepthDirection;
  /** Layer B: 模様全体の回転方向。left(既定)/right。奥行き方向とは独立。 */
  tunnelRotationDirection: TunnelRotationDirection;
  /** Layer A: 収縮刺激そのものの速度。既存の基準速度(speedPxPerSecFromWavelength)に乗じる係数。 */
  layerASpeedScale: number;
  /** Layer A: 収縮刺激そのものの大きさ(画面短辺に対する半径比)。 */
  layerASizeRatio: number;
  /**
   * Layer A(まん中の円)の動く向き。receding(既定)＝外から内へ縮む／ looming＝内から外へ広がる。
   * ユーザー指示(2026-11-03)で追加し、ランダムモードの対象にも含める。速度レンジは向きに関係なく同じ(3Hz未満)。
   */
  layerADirection: MotionDirection;
  /**
   * UFO逃走シーン(revision3)の背景(ネオントンネル／スターフィールド)の回転量。
   * Layer A/Bの速度・形状設定とは完全に独立。安全要件「OFF／弱／標準で回転を止められること」に対応する。
   */
  ufoBackgroundRotation: UfoBackgroundRotationLevel;
  /**
   * unified-random-mode実装依頼書：パネル下部の「ランダム」ボタンを押すと入る永続モード。
   * trueの間、`WarpGaborMatchModeScreen.ts`は背景を使うフェーズ(initialAdaptation/topupAdaptation)へ
   * 切り替わるたびに`rerollWarpGaborMatchBackgroundSettings()`でこのオブジェクトの背景8項目
   * (tunnelSpeedScale/depthPower/curveAmplitudeScale/sectorCount/tunnelDepthDirection/
   * tunnelRotationDirection/layerASpeedScale/layerASizeRatio)を再抽選し続ける。
   * ユーザーがスライダー/セレクトを手動変更したらfalseへ戻す。ufoBackgroundRotationはランダム対象外。
   */
  randomModeEnabled: boolean;
}

export const WARP_GABOR_MATCH_SETTING_RANGES = {
  tunnelSpeedScale: { min: 0.6, max: 1, step: 0.05 },
  depthPower: { min: 0.7, max: 1.5, step: 0.1 },
  curveAmplitudeScale: { min: 0, max: 1.6, step: 0.1 },
  sectorCount: { min: 8, max: 24, step: 4 },
  layerASpeedScale: { min: 0.6, max: 1, step: 0.05 },
  layerASizeRatio: { min: 0.2, max: 0.3, step: 0.01 },
} as const;

export function standardWarpGaborMatchSettings(): WarpGaborMatchSettings {
  return {
    id: "current", tunnelSpeedScale: 1, depthPower: 1, curveAmplitudeScale: 1, sectorCount: 16,
    layerASpeedScale: 1, layerASizeRatio: 0.25, layerADirection: "receding", ufoBackgroundRotation: "weak",
    tunnelDepthDirection: "CONTRACTING", tunnelRotationDirection: "left", randomModeEnabled: false,
  };
}

export type WarpGaborMatchConditionLabel = "standard" | "custom";

export function conditionLabelFor(settings: WarpGaborMatchSettings): WarpGaborMatchConditionLabel {
  const standard = standardWarpGaborMatchSettings();
  return settings.tunnelSpeedScale === standard.tunnelSpeedScale
    && settings.depthPower === standard.depthPower
    && settings.curveAmplitudeScale === standard.curveAmplitudeScale
    && settings.sectorCount === standard.sectorCount
    && settings.layerASpeedScale === standard.layerASpeedScale
    && settings.layerASizeRatio === standard.layerASizeRatio
    && settings.layerADirection === standard.layerADirection
    && settings.ufoBackgroundRotation === standard.ufoBackgroundRotation
    && settings.tunnelDepthDirection === standard.tunnelDepthDirection
    && settings.tunnelRotationDirection === standard.tunnelRotationDirection
    && settings.randomModeEnabled === standard.randomModeEnabled ? "standard" : "custom";
}

function randomStepValue(range: { min: number; max: number; step: number }, random: () => number): number {
  const stepCount = Math.max(1, Math.round((range.max - range.min) / range.step));
  const index = Math.min(stepCount, Math.floor(random() * (stepCount + 1)));
  const decimals = Math.max(0, (String(range.step).split(".")[1] ?? "").length);
  return Number((range.min + index * range.step).toFixed(decimals));
}

/**
 * unified-random-mode実装依頼書：「ランダム」ボタン押下時、および`randomModeEnabled`中に
 * 背景を使うフェーズへ切り替わるたびに呼ぶ、背景8項目の一括再抽選。各値は既存スライダーの
 * min〜max・step刻みの範囲内だけで選ぶ(安全上の可動範囲を超える値は生成しない)。
 * `id`・`ufoBackgroundRotation`・`randomModeEnabled`はこの関数では変更しない(呼び出し側の責務)。
 */
export function rerollWarpGaborMatchBackgroundSettings(
  settings: WarpGaborMatchSettings,
  random: () => number = Math.random,
): WarpGaborMatchSettings {
  return {
    ...settings,
    tunnelSpeedScale: randomStepValue(WARP_GABOR_MATCH_SETTING_RANGES.tunnelSpeedScale, random),
    depthPower: randomStepValue(WARP_GABOR_MATCH_SETTING_RANGES.depthPower, random),
    curveAmplitudeScale: randomStepValue(WARP_GABOR_MATCH_SETTING_RANGES.curveAmplitudeScale, random),
    sectorCount: randomStepValue(WARP_GABOR_MATCH_SETTING_RANGES.sectorCount, random),
    layerASpeedScale: randomStepValue(WARP_GABOR_MATCH_SETTING_RANGES.layerASpeedScale, random),
    layerASizeRatio: randomStepValue(WARP_GABOR_MATCH_SETTING_RANGES.layerASizeRatio, random),
    tunnelDepthDirection: random() < 0.5 ? "CONTRACTING" : "EXPANDING",
    tunnelRotationDirection: random() < 0.5 ? "left" : "right",
    layerADirection: random() < 0.5 ? "receding" : "looming",
  };
}
