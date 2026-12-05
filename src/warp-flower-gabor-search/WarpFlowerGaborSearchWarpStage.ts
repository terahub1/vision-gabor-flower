import { RecedingMotionRenderer, type RecedingMotionParams } from "../warp-mission/RecedingMotionRenderer";
import { speedPxPerSecFromWavelength, wavelengthPxFromRadius } from "../warp-mission/warpMissionCalibration";
import {
  CurvedTunnelDecorationRenderer, CURVED_TUNNEL_SPEED_B_UNITS_PER_SEC, type CurvedTunnelDecorationParams,
} from "../warp-gabor-match/CurvedTunnelDecorationRenderer";
import { standardWarpGaborMatchSettings, type WarpGaborMatchSettings } from "../warp-gabor-match/WarpGaborMatchSettings";
import { ADJUST_PANEL_HTML, bindWarpFlowerGaborSearchAdjustPanel } from "./WarpFlowerGaborSearchAdjustPanel";
import { CURSOR_HIDE_AFTER_MS, FIXATION_DIAMETER_CSS_PX, RANDOM_MODE_NOTICE, WARP_CHANT_MESSAGE } from "./WarpFlowerGaborSearchConstants";
import { rerollWarpFlowerGaborSearchSettings } from "./WarpFlowerGaborSearchSettings";

/**
 * 宇宙ワープ(`WarpGaborMatchModeScreen.ts`)の`motionParams()`・`decorationParams()`と
 * 同じ式をこのファイルの中だけで再現する（design 3-2：宇宙ワープ側は一切変更しない）。
 */
export const WARP_STAGE_CONTRAST = 1;
export const WARP_STAGE_REDUCED_MOTION_SPEED_SCALE = 0.15;

export function warpDecorationParams(
  centerX: number, centerY: number, settings: WarpGaborMatchSettings, reducedMotion: boolean,
): Omit<CurvedTunnelDecorationParams, "outerRadiusPx"> {
  const rawSpeedB = CURVED_TUNNEL_SPEED_B_UNITS_PER_SEC * settings.tunnelSpeedScale;
  const speedB = reducedMotion ? rawSpeedB * WARP_STAGE_REDUCED_MOTION_SPEED_SCALE : rawSpeedB;
  return {
    centerX, centerY, depthPower: settings.depthPower, speedBUnitsPerSec: speedB,
    sectorCount: settings.sectorCount, curveAmplitudeScale: settings.curveAmplitudeScale,
    depthDirection: settings.tunnelDepthDirection, rotationDirection: settings.tunnelRotationDirection,
    reducedMotion,
  };
}

export function warpMotionParams(
  canvasWidth: number, canvasHeight: number, settings: WarpGaborMatchSettings, reducedMotion: boolean,
): {
  params: Omit<RecedingMotionParams, "backgroundColor">;
  outerRadiusPx: number;
  decoration: Omit<CurvedTunnelDecorationParams, "outerRadiusPx">;
} {
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight / 2;
  const shortSide = Math.min(canvasWidth, canvasHeight);
  const radiusPx = shortSide * settings.layerASizeRatio;
  const wavelengthPx = wavelengthPxFromRadius(radiusPx);
  const rawSpeed = speedPxPerSecFromWavelength(wavelengthPx) * settings.layerASpeedScale;
  const speedPxPerSec = reducedMotion ? rawSpeed * WARP_STAGE_REDUCED_MOTION_SPEED_SCALE : rawSpeed;
  return {
    params: { direction: settings.layerADirection, centerX, centerY, stimulusRadiusPx: radiusPx, wavelengthPx, speedPxPerSec, contrast: WARP_STAGE_CONTRAST },
    outerRadiusPx: Math.hypot(centerX, centerY),
    decoration: warpDecorationParams(centerX, centerY, settings, reducedMotion),
  };
}

export interface WarpFlowerGaborSearchWarpStageOptions {
  /** falseなら⚙「動きを調整」ボタン・パネルを一切作らない(動画モード用)。省略時true。 */
  showAdjustButton?: boolean;
}

export interface WarpFlowerGaborSearchWarpStage {
  element: HTMLElement;
  /** 現在の設定でワープを`durationMs`だけ再生し、終わったら解決する(ランダム中なら始めに選び直す)。 */
  play(durationMs: number): Promise<void>;
  /** trueの間、残り時間・背景の動きをすべて止める(直前の絵のまま止まる)。 */
  setFrozen(frozen: boolean): void;
  /** ⚙パネルが開いていれば閉じてtrueを返す。閉じていればfalse。 */
  closeAdjustPanelIfOpen(): boolean;
  destroy(): void;
}

/** 止めていた実時間の合計を差し引く、一時停止つきの仮想時計。setFrozenとパネル開閉の両方から使う。 */
function createPausableClock() {
  let pausedAccumMs = 0;
  let pauseStartedAt: number | undefined;
  let paused = false;
  return {
    setPaused(value: boolean): void {
      if (value === paused) return;
      if (value) { pauseStartedAt = performance.now(); } else {
        pausedAccumMs += performance.now() - (pauseStartedAt ?? performance.now());
        pauseStartedAt = undefined;
      }
      paused = value;
    },
    now(): number {
      const base = paused ? (pauseStartedAt ?? performance.now()) : performance.now();
      return base - pausedAccumMs;
    },
  };
}

/** テストから`user-select`・`caret-color`対策(改訂2)の有無を確かめられるよう、文字列として公開する。 */
export const WARP_STAGE_STYLE = `
.wfgs-warp-stage{position:relative;width:100%;height:100%;background:#0b0c10;overflow:hidden}
.wfgs-warp-stage.cursor-hidden{cursor:none}
.wfgs-warp-stage,.wfgs-warp-stage *{user-select:none;-webkit-user-select:none;caret-color:transparent}
.wfgs-warp-adjust-panel,.wfgs-warp-adjust-panel *{user-select:auto;-webkit-user-select:auto}
.wfgs-warp-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.wfgs-warp-fixation{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:${FIXATION_DIAMETER_CSS_PX}px;height:${FIXATION_DIAMETER_CSS_PX}px;border-radius:50%;background:#d92727;z-index:2;pointer-events:none}
.wfgs-warp-chant{position:fixed;top:calc(72px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:min(640px,calc(100% - 32px));margin:0;padding:8px 16px;border-radius:12px;background:rgba(11,12,16,.72);color:#F2F5FB;font-size:20px;font-weight:700;line-height:1.5;text-align:center;z-index:5;pointer-events:none;opacity:0;transition:opacity .5s ease}
.wfgs-warp-chant.wfgs-visible{opacity:1}
@media (max-width:479px){.wfgs-warp-chant{font-size:17px}}
.wfgs-warp-random{position:fixed;left:16px;bottom:64px;z-index:6;background:rgba(126,203,255,.18);border:1px solid #7ecbff;color:#7ecbff;font-weight:700;border-radius:999px;padding:4px 12px;font-size:13px;white-space:nowrap;margin:0}
.wfgs-warp-random[hidden]{display:none}
.wfgs-warp-countdown{position:fixed;left:16px;bottom:16px;z-index:6;background:rgba(27,29,36,.85);border:1px solid #444b57;color:#e8e8ec;border-radius:999px;padding:6px 14px;font-size:14px;white-space:nowrap;margin:0}
.wfgs-warp-adjust-toggle{position:fixed;top:16px;right:16px;z-index:6;min-width:44px;min-height:44px;padding:6px;font-size:20px;line-height:1;cursor:pointer;border:2px solid #9aa0aa;border-radius:12px;background:#1b1d24;color:#e8e8ec}
.wfgs-warp-adjust-panel{position:fixed;top:0;right:0;bottom:0;width:min(360px,88vw);background:rgba(27,29,36,.96);border-left:1px solid #444b57;padding:16px 16px calc(84px + env(safe-area-inset-bottom));z-index:20;display:flex;flex-direction:column;gap:12px;cursor:auto;color:#e8e8ec}
.wfgs-warp-adjust-panel[hidden]{display:none}
.wfgs-warp-adjust-panel h2{margin:0 0 4px}
.wfgs-warp-adjust-panel label{display:block;margin:12px 0}
.wfgs-warp-adjust-panel input,.wfgs-warp-adjust-panel select{font:inherit;min-height:44px;max-width:100%;background:#1b1d24;color:#e8e8ec;border:1px solid #444b57;border-radius:8px}
.wfgs-warp-adjust-panel button{min-height:48px;padding:0 12px;border:2px solid #9aa0aa;border-radius:12px;background:#1b1d24;color:#e8e8ec;font:inherit;cursor:pointer}
.wfgs-adjust-paused-note{margin:0 0 12px;color:#f0c85d;font-weight:700}
.wfgs-random-mode-note{margin:0 0 12px;color:#7ecbff;font-weight:700}
.wfgs-adjust-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain}
.wfgs-adjust-actions{flex:0 0 auto;display:flex;flex-wrap:wrap;gap:8px;padding-top:12px;border-top:1px solid #444b57}
.wfgs-adjust-actions button{flex:1 1 128px;min-width:0}
`;

export function createWarpFlowerGaborSearchWarpStage(options: WarpFlowerGaborSearchWarpStageOptions = {}): WarpFlowerGaborSearchWarpStage {
  const showAdjustButton = options.showAdjustButton ?? true;
  const root = document.createElement("div");
  root.className = "wfgs-warp-stage";
  root.innerHTML = `<style>${WARP_STAGE_STYLE}</style><canvas class="wfgs-warp-canvas" aria-hidden="true"></canvas><div class="wfgs-warp-fixation" role="img" aria-label="まん中の赤い点"></div><p class="wfgs-warp-chant" role="note">${WARP_CHANT_MESSAGE}</p><p class="wfgs-warp-random" hidden>${RANDOM_MODE_NOTICE}</p><p class="wfgs-warp-countdown"></p>${showAdjustButton ? `<button type="button" class="wfgs-warp-adjust-toggle" aria-label="動きを調整">⚙</button><div class="wfgs-warp-adjust-panel" hidden>${ADJUST_PANEL_HTML}</div>` : ""}`;
  const canvas = root.querySelector<HTMLCanvasElement>("canvas")!;
  const chant = root.querySelector<HTMLElement>(".wfgs-warp-chant")!;
  const countdown = root.querySelector<HTMLElement>(".wfgs-warp-countdown")!;
  const randomLabel = root.querySelector<HTMLElement>(".wfgs-warp-random")!;
  const adjustToggle = root.querySelector<HTMLButtonElement>(".wfgs-warp-adjust-toggle");
  const adjustPanel = root.querySelector<HTMLElement>(".wfgs-warp-adjust-panel");
  const context = canvas.getContext("2d")!;

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const motion = new RecedingMotionRenderer(canvas);
  const decoration = new CurvedTunnelDecorationRenderer(canvas);
  let settings: WarpGaborMatchSettings = { ...standardWarpGaborMatchSettings(), randomModeEnabled: true };

  let destroyed = false;
  let frozen = false;
  let panelOpen = false;
  let frame: number | undefined;
  /** 残り時間のカウントダウン用。setFrozenとパネル開閉の両方で止まる。 */
  const virtualClock = createPausableClock();
  /** 描画の経過時間用。setFrozenでのみ止まる(⚙パネルを開いている間は動き続ける)。 */
  const animationClock = createPausableClock();
  let stepStartedAtVirtualMs = 0;
  let stepStartedAtAnimationMs = 0;
  let endsAtVirtualMs = 0;
  let resolveCurrent: (() => void) | undefined;
  let cursorHideTimer: ReturnType<typeof setTimeout> | undefined;

  function updatePauseState(): void {
    virtualClock.setPaused(frozen || panelOpen);
    animationClock.setPaused(frozen);
  }

  function resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const rect = root.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }

  function tick(): void {
    if (destroyed) return;
    if (document.visibilityState === "hidden") { frame = requestAnimationFrame(tick); return; }
    resize();
    context.fillStyle = "#0b0c10";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const elapsedMs = Math.max(0, animationClock.now() - stepStartedAtAnimationMs);
    const { params, outerRadiusPx, decoration: decorationBase } = warpMotionParams(canvas.width, canvas.height, settings, reducedMotion);
    decoration.render(elapsedMs, { ...decorationBase, outerRadiusPx });
    motion.render(elapsedMs, { ...params, backgroundColor: "#0b0c10" });
    randomLabel.hidden = !settings.randomModeEnabled;
    if (resolveCurrent) {
      const remainingMs = Math.max(0, endsAtVirtualMs - virtualClock.now());
      const prefix = panelOpen ? `⏸ 調整中／タイマーは止まっています（残り ${Math.ceil(remainingMs / 1000)}秒）` : `あと ${Math.ceil(remainingMs / 1000)}秒`;
      countdown.textContent = prefix;
      if (remainingMs <= 0 && !panelOpen) {
        const resolve = resolveCurrent;
        resolveCurrent = undefined;
        resolve();
      }
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  function scheduleCursorHide(): void {
    if (cursorHideTimer) clearTimeout(cursorHideTimer);
    cursorHideTimer = setTimeout(() => { root.classList.add("cursor-hidden"); }, CURSOR_HIDE_AFTER_MS);
  }
  function onPointerMove(event: PointerEvent): void {
    if (event.pointerType !== "mouse") return;
    root.classList.remove("cursor-hidden");
    scheduleCursorHide();
  }
  root.addEventListener("pointermove", onPointerMove);

  function openAdjustPanel(): void {
    if (!adjustPanel || panelOpen || frozen) return;
    panelOpen = true;
    updatePauseState();
    adjustPanelBinding?.render();
    adjustPanel.hidden = false;
  }
  function closeAdjustPanel(): void {
    if (!adjustPanel || !panelOpen) return;
    panelOpen = false;
    updatePauseState();
    adjustPanel.hidden = true;
  }
  adjustToggle?.addEventListener("click", openAdjustPanel);
  const adjustPanelBinding = adjustPanel ? bindWarpFlowerGaborSearchAdjustPanel(adjustPanel, {
    getSettings: () => settings,
    setSettings: (next) => { settings = next; },
    onClose: closeAdjustPanel,
  }) : undefined;

  /** キャレットブラウジング中に残る「赤い点の下の縦線」対策(改訂2)。選択とキャレットを外す。 */
  function clearSelectionAndCaret(): void {
    window.getSelection()?.removeAllRanges();
    const active = document.activeElement;
    if (active instanceof HTMLElement && root.contains(active) && active.tagName !== "BUTTON") active.blur();
  }

  function play(durationMs: number): Promise<void> {
    return new Promise((resolve) => {
      if (settings.randomModeEnabled) settings = rerollWarpFlowerGaborSearchSettings(settings);
      clearSelectionAndCaret();
      root.classList.add("cursor-hidden");
      if (cursorHideTimer) clearTimeout(cursorHideTimer);
      chant.classList.remove("wfgs-visible");
      void chant.offsetWidth; // 再フェードインさせるため、一度styleを確定させてから"wfgs-visible"を付け直す
      requestAnimationFrame(() => chant.classList.add("wfgs-visible"));
      stepStartedAtVirtualMs = virtualClock.now();
      stepStartedAtAnimationMs = animationClock.now();
      endsAtVirtualMs = stepStartedAtVirtualMs + durationMs;
      resolveCurrent = resolve;
    });
  }

  function setFrozen(value: boolean): void {
    frozen = value;
    updatePauseState();
  }

  function closeAdjustPanelIfOpen(): boolean {
    if (!panelOpen) return false;
    closeAdjustPanel();
    return true;
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (cursorHideTimer) clearTimeout(cursorHideTimer);
    root.removeEventListener("pointermove", onPointerMove);
  }

  return { element: root, play, setFrozen, closeAdjustPanelIfOpen, destroy };
}
