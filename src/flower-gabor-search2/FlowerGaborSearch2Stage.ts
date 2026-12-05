import { TRANSITION_HALF_S } from "../flower-gabor/FlowerGaborConstants";
import { createFlowerGaborMotion, flowerGaborPose, startCondition, updateFlowerGaborMotion, type FlowerGaborMotion } from "../flower-gabor/FlowerGaborMotion";
import { hitTest, type FrameRecord } from "../flower-gabor-search/FlowerGaborSearchHitTest";
import { RING_CORRECT_COLOR, RING_WRONG_COLOR } from "../flower-gabor-search/FlowerGaborSearchConstants";
import { facing } from "../flower-gabor-search/FlowerGaborSearchGeometry";
import { CAMERA_DISTANCE, DENSITY_OPTIONS, MAX_DEVICE_PIXEL_RATIO } from "../flower-vision/FlowerVisionConstants";
import { normalize } from "../flower-vision/FlowerVisionGeometry";
import { rotatePoint } from "../flower-vision/FlowerVisionRenderer";
import {
  DRAG_HOLD_DOWN_S, DRAG_HOLD_UP_S, DENSITY_LABELS, FEEDBACK_RING_S, FOCUS_HOLD_DOWN_S, FOCUS_HOLD_S, FOCUS_TURN_S,
  GABOR_APPEAR_DELAY_S, GABOR_FADE_IN_S, INTRO_MESSAGE, KEY_ROTATE_DEG, LATITUDE_OPTIONS_DEG, MANUAL_RESET_S,
  MESSAGE_AREA_HEIGHT_CSS_PX, MESSAGE_STYLES, MOVING_LAYER_MAX_SAMPLES, NEXT_TRIAL_NOTICE, NOTICE_S,
  PAD_ACTIVE_BORDER_COLOR, SEARCH2_SPEED_OPTIONS, SETTING_GROUP_LABELS, STOPPED_HOLD_THRESHOLD, type MessageStyle, type Pose,
} from "./FlowerGaborSearch2Constants";
import { applyDrag, composePose, focusRotation, noManualRotation, quaternionBetween, resetStep, type Quaternion } from "./FlowerGaborSearch2Manual";
import { search2TapTargets, splitStage2, type Search2StageSplit } from "./FlowerGaborSearch2Grid";
import { buildSearch2CandidateLayer, drawSearch2, type CandidateLayer2, type FeedbackRing2 } from "./FlowerGaborSearch2Renderer";
import { createSearch2Settings, resolveSearch2Settings, type Choice, type Search2Settings } from "./FlowerGaborSearch2Settings";
import { answerSearch2, currentSampleOrientation, followSampleOrientation, nextSearch2Trial, type Search2Session, type Search2Trial } from "./FlowerGaborSearch2Trials";
import {
  nextDragStep, pickWrongCandidate, randomInRange, VIDEO_DRAG_AROUND_MAX_S, VIDEO_DRAG_AROUND_MIN_S,
  VIDEO_FINGER_DIAMETER_CSS_PX, VIDEO_FINGER_FADE_S, VIDEO_FINGER_OPACITY, VIDEO_FOCUS_MAX_S, VIDEO_FOCUS_TOLERANCE_DEG,
  VIDEO_LOOK_AROUND_MAX_S, VIDEO_LOOK_AROUND_MIN_S, VIDEO_MAX_AIM_ATTEMPTS, VIDEO_RELEASE_WAIT_MAX_S,
  VIDEO_RELEASE_WAIT_MIN_S, VIDEO_TAP_MARK_DURATION_S, VIDEO_TAP_MARK_END_DIAMETER_CSS_PX,
  VIDEO_TAP_MARK_START_DIAMETER_CSS_PX, type VideoCandidateFacing,
} from "../warp-flower-gabor-search/WarpFlowerGaborSearchVideo";
import { createButton } from "../app/screenTypes";

type Phase = "reveal" | "intro" | "appear" | "answer" | "feedback" | "cover";
const smooth = (v: number): number => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };

export interface FlowerGaborSearch2StageOptions {
  /** falseなら「せってい」ボタン・パネルを一切作らない（設定は常にランダムのまま）。 */
  showSettingsButton: boolean;
  /** trueなら、なぞる・タップを自動で行い、指の印・タップの印を出す（動画モード用）。省略時false。 */
  videoMode?: boolean;
}

export interface FlowerGaborSearch2PlayResult { correct: boolean; session: Search2Session; }

export interface FlowerGaborSearch2Stage {
  /** main(球・パッド)とfooter(文字・とめる等)を持つ要素。呼び出し側のレイアウトに差し込む。 */
  element: HTMLElement;
  /** 1問を出し、幕が閉じきったら結果を返す。sessionはこの問題の分の答えが反映された新しい値。 */
  playQuestion(session: Search2Session, questionNumber: number, total: number): Promise<FlowerGaborSearch2PlayResult>;
  /** trueの間、経過時間の進行をすべて止める(球の回転・3秒の待ち・答えたあとの流れ)。直前の絵のまま止まる。 */
  setFrozen(frozen: boolean): void;
  /** 動画モードのときだけ意味を持つ。次のplayQuestion()を、わざと正解以外を選ぶ問題にする。 */
  setVideoShouldMistake(shouldMistake: boolean): void;
  /** requestAnimationFrame・ResizeObserver・イベントリスナーをすべて外す。 */
  destroy(): void;
}

const STYLE = `
.fgs2-stage{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;color:#8A93A6;font:14px/1.4 system-ui,sans-serif}
.fgs2-stage *{box-sizing:border-box}
.fgs2-stage main{position:relative;min-width:0;min-height:0;flex:1 1 auto}
.fgs2-stage canvas{display:block;width:100%;height:100%;touch-action:none}
.fgs2-stage footer{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 12px 10px;min-height:76px;flex:0 0 auto}
.fgs2-stage .row{display:flex;justify-content:center;align-items:center;gap:6px;flex-wrap:wrap}
.fgs2-stage button{flex:0 0 auto;min-width:0;min-height:48px;padding:0 12px;border:1px solid #2A2F3A;border-radius:8px;background:transparent;color:#DDE4F2;font:14px system-ui;font-weight:400;cursor:pointer}
.fgs2-stage button[aria-pressed="true"]{border-color:#59627A;color:#DDE4F2}
.fgs2-stage .settings button{color:#8A93A6}
.fgs2-stage .pad{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1.5px solid #59627A;border-radius:50%;background:rgba(255,255,255,0.04);color:#8A93A6;touch-action:none;z-index:2;transition:opacity .2s ease}
.fgs2-stage .pad .pad-icon{font-size:28px;line-height:1;color:#DDE4F2}
.fgs2-stage .pad .pad-text{font-size:12px;margin-top:2px}
.fgs2-stage .pad.active,.fgs2-stage .pad:focus-visible{border-color:${PAD_ACTIVE_BORDER_COLOR}}
.fgs2-stage .settings[hidden]{display:none}
.fgs2-stage .settings{display:flex;flex-direction:column;align-items:center;gap:8px}
.fgs2-stage .settings .group{display:flex;flex-direction:column;align-items:center;gap:4px}
.fgs2-stage .settings .heading{font-size:12px;color:#8A93A6}
.fgs2-stage [aria-live]{min-height:${MESSAGE_AREA_HEIGHT_CSS_PX}px;display:flex;align-items:center;justify-content:center;text-align:center}
.fgs2-stage .progress{display:flex;align-items:center;justify-content:center;text-align:center}
.fgs2-stage .video-finger{position:absolute;top:50%;left:50%;width:${VIDEO_FINGER_DIAMETER_CSS_PX}px;height:${VIDEO_FINGER_DIAMETER_CSS_PX}px;margin:${-VIDEO_FINGER_DIAMETER_CSS_PX / 2}px 0 0 ${-VIDEO_FINGER_DIAMETER_CSS_PX / 2}px;border-radius:50%;background:rgba(255,255,255,${VIDEO_FINGER_OPACITY});box-shadow:0 0 6px rgba(0,0,0,.35);pointer-events:none;opacity:0;transition:opacity ${VIDEO_FINGER_FADE_S}s ease;z-index:3}
.fgs2-stage .video-tap{position:absolute;top:0;left:0;border-radius:50%;border:2px solid rgba(255,255,255,.9);pointer-events:none;opacity:0}
.fgs2-stage .video-tap[hidden]{display:none}
`;

export function createFlowerGaborSearch2Stage(options: FlowerGaborSearch2StageOptions): FlowerGaborSearch2Stage {
  const root = document.createElement("div");
  root.className = "fgs2-stage";
  root.innerHTML = `<style>${STYLE}</style><main></main><footer><div aria-live="polite"></div><div class="progress"></div><div class="row controls"></div><div class="settings" hidden></div></footer>`;
  const stage = root.querySelector("main")!;
  const message = root.querySelector<HTMLElement>("[aria-live]")!;
  const progress = root.querySelector<HTMLElement>(".progress")!;
  const controls = root.querySelector<HTMLElement>(".controls")!;
  const settingsPanel = root.querySelector<HTMLElement>(".settings")!;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "まわる球に、ガボールが30こ はってあります");
  stage.append(canvas);
  const context = canvas.getContext("2d")!;
  const pad = document.createElement("div");
  pad.className = "pad";
  pad.setAttribute("aria-label", "球をまわすパッド。なぞるか、やじるしキーで まわせます");
  pad.tabIndex = 0;
  pad.innerHTML = `<span class="pad-icon" aria-hidden="true">⟲</span><span class="pad-text">なぞって まわす</span>`;
  stage.append(pad);
  const videoMode = options.videoMode ?? false;
  let videoFinger: HTMLElement | undefined;
  let videoTap: HTMLElement | undefined;
  if (videoMode) {
    videoFinger = document.createElement("div");
    videoFinger.className = "video-finger";
    videoFinger.setAttribute("aria-hidden", "true");
    pad.append(videoFinger);
    videoTap = document.createElement("div");
    videoTap.className = "video-tap";
    videoTap.hidden = true;
    videoTap.setAttribute("aria-hidden", "true");
    stage.append(videoTap);
  }
  const flowerLinesPlain = new URLSearchParams(location.search).get("flowerLines") === "plain";

  let settings: Search2Settings = createSearch2Settings();
  let session: Search2Session | undefined;
  let questionNumber = 1;
  let total = 1;
  let trial: Search2Trial | undefined;
  let phase: Phase = "answer";
  let active = false;
  let motion: FlowerGaborMotion | undefined;
  let autoPose: Pose = { yaw: 0, pitch: 0, roll: 0, scale: 1 };
  let pose = autoPose;
  let qManual: Quaternion = noManualRotation();
  let hold = 1;
  let dragging = false;
  let resetAt: number | undefined;
  let sampleOrientationDeg = 0;
  let frequency: number = DENSITY_OPTIONS[0].frequency;
  let split: Search2StageSplit = splitStage2(1, 1);
  let ratio = 1;
  let record: FrameRecord | undefined;
  let correct = false;
  let selected: number | undefined;
  let feedbackTurnQ0: Quaternion | undefined;
  let warning = false;
  let curtain = 1;
  let tau = 0;
  let elapsed = 0;
  let introElapsed = 0;
  let destroyed = false;
  let frozen = false;
  let frame: number | undefined;
  let last: number | undefined;
  let noticeRemaining = 0;
  let resolveCurrent: ((result: FlowerGaborSearch2PlayResult) => void) | undefined;

  // --- 止まっているときは候補の層を画面の画素の細かさで1回だけ描いて使い回す(revision4 2-1-3) ---
  let frozenLayer: CandidateLayer2 | undefined;
  let frozenLayerTrial: Search2Trial | undefined;
  let frozenLayerWidth = 0;
  let frozenLayerHeight = 0;
  let wasStopped = false;

  /** 姿勢がこれ以上変わらない(とみなせる)かどうか。「とめる」中、答えたあとの正面固定の間、
   * パッドをなぞり終えて自動回転(hold)がほぼ0のときのいずれか。 */
  function isStopped(): boolean {
    if (dragging || resetAt !== undefined) return false;
    if (phase === "feedback") return elapsed >= FEEDBACK_RING_S + FOCUS_TURN_S;
    if (phase !== "answer" && phase !== "intro" && phase !== "appear") return false;
    return (motion?.flower.paused ?? false) || hold <= STOPPED_HOLD_THRESHOLD;
  }

  // --- 動画モード：自動でなぞる・タップする ------------------------------------------------
  let videoShouldMistake = false;
  type VideoSubPhase = "lookAround" | "dragAround" | "aim" | "release" | undefined;
  let videoSubPhase: VideoSubPhase;
  let videoSubElapsed = 0;
  let videoSubDuration = 0;
  let videoDragDirX = 0;
  let videoDragDirY = 0;
  let videoDragSpeed = 0;
  let videoAimAttempts = 0;
  let videoAimTargetIndex: number | undefined;
  let videoFingerOffsetX = 0;
  let videoFingerOffsetY = 0;
  let videoTapElapsed: number | undefined;

  function currentAppear(): number {
    if (phase === "appear") return smooth(introElapsed / GABOR_FADE_IN_S);
    if (phase === "reveal" || phase === "intro") return 0;
    return 1;
  }
  function applyMessageStyle(el: HTMLElement, style: MessageStyle): void {
    el.style.fontSize = `${style.fontSizeCssPx}px`;
    el.style.fontWeight = style.fontWeight;
    el.style.color = style.color;
  }
  function syncPauseButton(): void {
    const isPaused = motion ? motion.flower.paused : false;
    pause.textContent = isPaused ? "動かす" : "止める";
    pause.setAttribute("aria-pressed", String(isPaused));
  }
  const pause = createButton("止める", () => {
    if (!motion) return;
    motion = { ...motion, flower: { ...motion.flower, paused: !motion.flower.paused } };
    syncPauseButton();
  });
  const reset = createButton("元に戻す", () => { if (phase === "feedback") return; resetAt = 0; });
  controls.append(pause, reset);
  let settingsButton: HTMLButtonElement | undefined;
  let latitudeButtons: Map<Choice<number>, HTMLButtonElement> | undefined;
  let speedButtons: Map<Choice<number>, HTMLButtonElement> | undefined;
  let frequencyButtons: Map<Choice<number>, HTMLButtonElement> | undefined;
  function updateSettingButtons(): void {
    latitudeButtons?.forEach((b, v) => b.setAttribute("aria-pressed", String(settings.latitude === v)));
    speedButtons?.forEach((b, v) => b.setAttribute("aria-pressed", String(settings.speed === v)));
    frequencyButtons?.forEach((b, v) => b.setAttribute("aria-pressed", String(settings.frequency === v)));
  }
  if (options.showSettingsButton) {
    settingsButton = createButton("せってい", () => {
      settingsPanel.hidden = !settingsPanel.hidden;
      settingsButton!.setAttribute("aria-expanded", String(!settingsPanel.hidden));
      updateSettingButtons();
    });
    controls.append(settingsButton);
    const addChoices = <T,>(
      key: keyof typeof SETTING_GROUP_LABELS, values: readonly { label: string; value: Choice<T> }[], apply: (v: Choice<T>) => void,
    ) => {
      const label = SETTING_GROUP_LABELS[key];
      const group = document.createElement("div");
      group.className = "group";
      const heading = document.createElement("span");
      heading.className = "heading";
      heading.textContent = label;
      group.append(heading);
      const row = document.createElement("div");
      row.className = "row";
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", label);
      group.append(row);
      const buttons = new Map<Choice<T>, HTMLButtonElement>();
      for (const item of values) {
        const button = createButton(item.label, () => { apply(item.value); updateSettingButtons(); });
        buttons.set(item.value, button);
        row.append(button);
      }
      settingsPanel.append(group);
      return buttons;
    };
    latitudeButtons = addChoices<number>("latitude", [{ label: "ランダム", value: "random" }, ...LATITUDE_OPTIONS_DEG.map((value) => ({ label: `${value}°`, value }))], (value) => { settings = { ...settings, latitude: value }; noticeRemaining = NOTICE_S; });
    speedButtons = addChoices<number>("speed", [{ label: "ランダム", value: "random" }, ...SEARCH2_SPEED_OPTIONS.map((x) => ({ label: x.label, value: x.multiplier }))], (value) => { settings = { ...settings, speed: value }; if (motion && typeof value === "number") motion = { ...motion, speedTarget: value }; });
    frequencyButtons = addChoices<number>("frequency", [{ label: "ランダム", value: "random" }, ...DENSITY_OPTIONS.map((x) => ({ label: DENSITY_LABELS[x.frequency] ?? x.label, value: x.frequency as number }))], (value) => { settings = { ...settings, frequency: value }; if (typeof value === "number") frequency = value; });
    updateSettingButtons();
  }

  function resize(): void {
    const b = stage.getBoundingClientRect();
    ratio = Math.min(devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
    canvas.width = Math.max(1, Math.round(b.width * ratio));
    canvas.height = Math.max(1, Math.round(b.height * ratio));
    split = splitStage2(b.width, b.height);
    const r = split.padRect;
    pad.style.left = `${r.x}px`;
    pad.style.top = `${r.y}px`;
    pad.style.width = `${r.width}px`;
    pad.style.height = `${r.height}px`;
  }

  function setupTrial(): void {
    resize();
    const resolved = resolveSearch2Settings(settings, split.sphereRadiusCssPx);
    trial = nextSearch2Trial(session!, resolved);
    frequency = trial.frequency;
    warning = resolved.belowMinimumTap;
    const wasPaused = motion ? motion.flower.paused : false;
    motion = motion ? startCondition("gabor-rotating", trial.latitudeDeg, motion) : createFlowerGaborMotion("gabor-rotating", trial.latitudeDeg);
    motion = { ...motion, flower: { ...motion.flower, paused: wasPaused }, speed: trial.speedMultiplier, speedTarget: trial.speedMultiplier };
    qManual = noManualRotation();
    resetAt = undefined;
    selected = undefined;
    feedbackTurnQ0 = undefined;
    introElapsed = 0;
    videoSubPhase = undefined;
    videoAimAttempts = 0;
    videoAimTargetIndex = undefined;
    videoTapElapsed = undefined;
    if (videoTap) videoTap.hidden = true;
    autoPose = flowerGaborPose(motion);
    pose = composePose(autoPose, qManual);
    sampleOrientationDeg = trial.candidates[trial.correctSlot].screenOrientationDeg;
    syncPauseButton();
  }

  function rebuildRecord(): void {
    if (!trial) return;
    const targets = search2TapTargets(trial.candidates.map((c) => c.center), trial.candidates.map((c) => c.frame), pose, split.sphereRadiusCssPx);
    record = {
      canvasWidth: canvas.width, canvasHeight: canvas.height,
      sphereRect: { x: Math.round(split.sphereDrawRect.x * ratio), y: Math.round(split.sphereDrawRect.y * ratio), width: Math.round(split.sphereDrawRect.width * ratio), height: Math.round(split.sphereDrawRect.height * ratio) },
      pose, candidates: trial.candidates.map((c, i) => ({ center: c.center, tapRadiusRad: targets[i].tapRadiusRad, selectable: targets[i].selectable })),
    };
  }

  // --- 動画モード：候補の画面上の位置・正面からのずれ・なぞる/タップの実行 --------------------
  const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));
  function videoCandidateScreenPointCssPx(index: number): { x: number; y: number } | undefined {
    if (!trial) return undefined;
    const r = rotatePoint(trial.candidates[index].center, pose);
    const f = CAMERA_DISTANCE / (CAMERA_DISTANCE - r[2]);
    const cx = split.sphereDrawRect.x + split.sphereDrawRect.width / 2;
    const cy = split.sphereDrawRect.y + split.sphereDrawRect.height / 2;
    return { x: cx + r[0] * split.sphereRadiusCssPx * f, y: cy - r[1] * split.sphereRadiusCssPx * f };
  }
  /** `trial.candidates[index]`を画面の中央へ動かすのに必要な、なぞる量(度＝CSS px)と、正面からの角度。 */
  function videoAimOffsetDeg(index: number): { x: number; y: number; facingDeg: number } | undefined {
    if (!trial) return undefined;
    const w = normalize(rotatePoint(trial.candidates[index].center, pose));
    const a = quaternionBetween(w, [0, 0, 1]);
    return {
      x: 2 * Math.asin(clamp1(a[2])) * 180 / Math.PI,
      y: 2 * Math.asin(clamp1(a[1])) * 180 / Math.PI,
      facingDeg: Math.acos(clamp1(w[2])) * 180 / Math.PI,
    };
  }
  /** ふつうのタップ(`select`)と同じ`hitTest`の経路。CSS px(stageの中の座標)で呼ぶ。 */
  function videoProbeHitAtCssPoint(point: { x: number; y: number }): number | undefined {
    if (!record) return undefined;
    return hitTest(point.x * ratio, point.y * ratio, record);
  }
  function setVideoFinger(dx: number, dy: number, visible: boolean): void {
    if (!videoFinger) return;
    if (visible) {
      const maxR = Math.max(0, split.padRect.width / 2 - VIDEO_FINGER_DIAMETER_CSS_PX / 2 - 4);
      videoFingerOffsetX = Math.max(-maxR, Math.min(maxR, videoFingerOffsetX + dx));
      videoFingerOffsetY = Math.max(-maxR, Math.min(maxR, videoFingerOffsetY + dy));
      videoFinger.style.transform = `translate(${videoFingerOffsetX}px, ${videoFingerOffsetY}px)`;
      videoFinger.style.opacity = "1";
    } else {
      videoFinger.style.opacity = "0";
    }
  }
  function showVideoTapMark(point: { x: number; y: number }): void {
    if (!videoTap) return;
    videoTap.style.left = `${point.x}px`;
    videoTap.style.top = `${point.y}px`;
    videoTap.hidden = false;
    videoTapElapsed = 0;
  }
  function updateVideoTapMark(dt: number): void {
    if (!videoTap || videoTapElapsed === undefined) return;
    videoTapElapsed += dt;
    const t = Math.min(1, videoTapElapsed / VIDEO_TAP_MARK_DURATION_S);
    const diameter = VIDEO_TAP_MARK_START_DIAMETER_CSS_PX + (VIDEO_TAP_MARK_END_DIAMETER_CSS_PX - VIDEO_TAP_MARK_START_DIAMETER_CSS_PX) * t;
    videoTap.style.width = `${diameter}px`;
    videoTap.style.height = `${diameter}px`;
    videoTap.style.marginLeft = `${-diameter / 2}px`;
    videoTap.style.marginTop = `${-diameter / 2}px`;
    videoTap.style.opacity = String(1 - t);
    if (videoTapElapsed >= VIDEO_TAP_MARK_DURATION_S) { videoTap.hidden = true; videoTapElapsed = undefined; }
  }
  function startVideoAutoPlay(): void {
    if (!videoMode || !trial) return;
    videoSubPhase = "lookAround";
    videoSubElapsed = 0;
    videoSubDuration = randomInRange(VIDEO_LOOK_AROUND_MIN_S, VIDEO_LOOK_AROUND_MAX_S);
    videoDragSpeed = 0;
    videoAimAttempts = 0;
    videoFingerOffsetX = 0;
    videoFingerOffsetY = 0;
    const targets = search2TapTargets(trial.candidates.map((c) => c.center), trial.candidates.map((c) => c.frame), trial.startPose, split.sphereRadiusCssPx);
    const infos: VideoCandidateFacing[] = trial.candidates.map((c, i) => ({
      index: i,
      facingDeg: Math.acos(clamp1(facing(c.center, trial!.startPose))) * 180 / Math.PI,
      selectable: targets[i].selectable,
    }));
    videoAimTargetIndex = videoShouldMistake ? pickWrongCandidate(infos, trial.correctSlot) : trial.correctSlot;
  }
  /** このフレームのなぞり操作を進める。指をはなして待ちきったらtrue(=このフレームでタップする)。 */
  function videoAutoPlayFrame(dt: number): boolean {
    if (!videoMode || phase !== "answer" || !trial || videoSubPhase === undefined) return false;
    if (videoSubPhase === "lookAround") {
      dragging = false;
      setVideoFinger(0, 0, false);
      videoSubElapsed += dt;
      if (videoSubElapsed >= videoSubDuration) {
        videoSubPhase = "dragAround";
        videoSubElapsed = 0;
        videoSubDuration = randomInRange(VIDEO_DRAG_AROUND_MIN_S, VIDEO_DRAG_AROUND_MAX_S);
        const angle = Math.random() * Math.PI * 2;
        videoDragDirX = Math.cos(angle);
        videoDragDirY = Math.sin(angle);
      }
      return false;
    }
    if (videoSubPhase === "dragAround") {
      dragging = true;
      resetAt = undefined;
      const step = nextDragStep({ x: videoDragDirX * 1000, y: videoDragDirY * 1000 }, videoDragSpeed, dt);
      qManual = applyDrag(qManual, step.dx, step.dy);
      videoDragSpeed = step.speed;
      setVideoFinger(step.dx, step.dy, true);
      videoSubElapsed += dt;
      if (videoSubElapsed >= videoSubDuration) { videoSubPhase = "aim"; videoSubElapsed = 0; }
      return false;
    }
    if (videoSubPhase === "aim") {
      dragging = true;
      resetAt = undefined;
      const targetIndex = videoAimTargetIndex ?? trial.correctSlot;
      const info = videoAimOffsetDeg(targetIndex);
      if (info) {
        const step = nextDragStep({ x: info.x, y: info.y }, videoDragSpeed, dt);
        qManual = applyDrag(qManual, step.dx, step.dy);
        videoDragSpeed = step.speed;
        setVideoFinger(step.dx, step.dy, true);
      }
      videoSubElapsed += dt;
      const reached = info !== undefined && info.facingDeg <= VIDEO_FOCUS_TOLERANCE_DEG;
      if (reached || videoSubElapsed >= VIDEO_FOCUS_MAX_S) {
        videoSubPhase = "release";
        videoSubElapsed = 0;
        videoSubDuration = randomInRange(VIDEO_RELEASE_WAIT_MIN_S, VIDEO_RELEASE_WAIT_MAX_S);
      }
      return false;
    }
    // "release"
    dragging = false;
    setVideoFinger(0, 0, false);
    videoSubElapsed += dt;
    return videoSubElapsed >= videoSubDuration;
  }
  /** なぞり終えたところで呼ぶ。ねらう候補をタップし、外れたら最大2回やり直す。 */
  function attemptVideoTap(): void {
    if (!trial) { videoSubPhase = undefined; return; }
    const targetIndex = videoAimTargetIndex ?? trial.correctSlot;
    const point = videoCandidateScreenPointCssPx(targetIndex);
    if (!point) { videoSubPhase = undefined; return; }
    const hitIndex = videoProbeHitAtCssPoint(point);
    if (hitIndex === targetIndex) {
      showVideoTapMark(point);
      performSelection(hitIndex);
      videoSubPhase = undefined;
      return;
    }
    videoAimAttempts += 1;
    if (videoAimAttempts < VIDEO_MAX_AIM_ATTEMPTS) {
      videoSubPhase = "aim";
      videoSubElapsed = 0;
      return;
    }
    let fallback = point;
    let bestDistance = Infinity;
    if (record) {
      for (let i = 0; i < trial.candidates.length; i += 1) {
        if (!record.candidates[i].selectable) continue;
        const p = videoCandidateScreenPointCssPx(i);
        if (!p) continue;
        const distance = Math.hypot(p.x - point.x, p.y - point.y);
        if (distance < bestDistance) { bestDistance = distance; fallback = p; }
      }
    }
    showVideoTapMark(fallback);
    const resolvedHit = videoProbeHitAtCssPoint(fallback);
    if (resolvedHit !== undefined) performSelection(resolvedHit);
    videoSubPhase = undefined;
  }

  function rings(): FeedbackRing2[] {
    if (phase !== "feedback" || selected === undefined || !trial || !record) return [];
    const out: FeedbackRing2[] = [{ candidateIndex: selected, color: correct ? RING_CORRECT_COLOR : RING_WRONG_COLOR, opacity: smooth(elapsed / FEEDBACK_RING_S), radiusRad: record.candidates[selected].tapRadiusRad }];
    if (!correct && elapsed >= FEEDBACK_RING_S) out.push({ candidateIndex: trial.correctSlot, color: RING_CORRECT_COLOR, opacity: smooth((elapsed - FEEDBACK_RING_S) / FEEDBACK_RING_S), radiusRad: record.candidates[trial.correctSlot].tapRadiusRad });
    return out;
  }

  function draw(): void {
    const appear = currentAppear();
    let layer: CandidateLayer2 | undefined;
    if (trial && appear > 0) {
      const stopped = isStopped();
      if (stopped) {
        const reusable = frozenLayer !== undefined && wasStopped && frozenLayerTrial === trial
          && frozenLayerWidth === canvas.width && frozenLayerHeight === canvas.height;
        if (!reusable) {
          frozenLayer = buildSearch2CandidateLayer(split, ratio, trial, pose, Infinity);
          frozenLayerTrial = trial;
          frozenLayerWidth = canvas.width;
          frozenLayerHeight = canvas.height;
        }
        layer = frozenLayer;
      } else {
        layer = buildSearch2CandidateLayer(split, ratio, trial, pose, MOVING_LAYER_MAX_SAMPLES);
        frozenLayer = undefined;
        frozenLayerTrial = undefined;
      }
      wasStopped = stopped;
    } else {
      wasStopped = false;
      frozenLayer = undefined;
      frozenLayerTrial = undefined;
    }
    drawSearch2(context, canvas, split, ratio, trial, pose, frequency, sampleOrientationDeg, layer, rings(), curtain, flowerLinesPlain, appear);
  }

  function copy(): void {
    pad.style.opacity = phase === "feedback" ? "0.4" : "1";
    const noticeActive = noticeRemaining > 0;
    const style = noticeActive ? MESSAGE_STYLES.notice : phase === "feedback" ? (correct ? MESSAGE_STYLES.correct : MESSAGE_STYLES.wrong) : MESSAGE_STYLES.prompt;
    applyMessageStyle(message, style);
    message.textContent = noticeActive ? NEXT_TRIAL_NOTICE : phase === "feedback" ? (correct ? "あたり！" : "こたえは これだよ") : (phase === "intro" || phase === "appear") ? INTRO_MESSAGE : warning ? "がめんを おおきくすると えらびやすいよ" : "おなじ もようを さがしてね";
    applyMessageStyle(progress, MESSAGE_STYLES.progress);
    progress.textContent = `${questionNumber} / ${total}`;
  }

  function advance(dt: number): void {
    if (noticeRemaining > 0) noticeRemaining = Math.max(0, noticeRemaining - dt);
    const videoTapRequested = videoAutoPlayFrame(dt);
    if (trial && motion) {
      const slowing = dragging || phase === "feedback";
      const downTau = dragging ? DRAG_HOLD_DOWN_S : FOCUS_HOLD_DOWN_S;
      hold += ((slowing ? 0 : 1) - hold) * (1 - Math.exp(-dt / (slowing ? downTau : DRAG_HOLD_UP_S)));
      motion = updateFlowerGaborMotion(motion, dt * hold);
      autoPose = flowerGaborPose(motion);
      if (phase === "feedback" && selected !== undefined) {
        elapsed += dt;
        if (feedbackTurnQ0 === undefined && elapsed >= FEEDBACK_RING_S) feedbackTurnQ0 = qManual;
        if (feedbackTurnQ0 !== undefined && elapsed < FEEDBACK_RING_S + FOCUS_TURN_S) {
          qManual = focusRotation(autoPose, feedbackTurnQ0, trial.candidates[trial.correctSlot].center, smooth((elapsed - FEEDBACK_RING_S) / FOCUS_TURN_S));
        }
        pose = composePose(autoPose, qManual);
      } else {
        if (resetAt !== undefined) { resetAt += dt; qManual = resetStep(qManual, resetAt); if (resetAt >= MANUAL_RESET_S) resetAt = undefined; }
        pose = composePose(autoPose, qManual);
      }
      const current = currentSampleOrientation(trial, pose);
      sampleOrientationDeg = followSampleOrientation(sampleOrientationDeg, current.orientation, current.facing, dt);
      rebuildRecord();
      updateVideoTapMark(dt);
      if (videoTapRequested) attemptVideoTap();
    }
    if (phase === "reveal") { tau += dt; curtain = 1 - smooth(tau / TRANSITION_HALF_S); if (tau >= TRANSITION_HALF_S) { phase = "intro"; introElapsed = 0; } }
    else if (phase === "intro") { introElapsed += dt; if (introElapsed >= GABOR_APPEAR_DELAY_S) { phase = "appear"; introElapsed = 0; } }
    else if (phase === "appear") { introElapsed += dt; if (introElapsed >= GABOR_FADE_IN_S) { phase = "answer"; introElapsed = 0; startVideoAutoPlay(); } }
    else if (phase === "feedback") { if (elapsed >= FEEDBACK_RING_S + FOCUS_TURN_S + FOCUS_HOLD_S) { phase = "cover"; elapsed = 0; } }
    else if (phase === "cover") {
      elapsed += dt;
      curtain = smooth(elapsed / TRANSITION_HALF_S);
      if (elapsed >= TRANSITION_HALF_S) {
        active = false;
        const result: FlowerGaborSearch2PlayResult = { correct, session: session! };
        const resolve = resolveCurrent;
        resolveCurrent = undefined;
        resolve?.(result);
      }
    }
    copy();
  }

  function tick(now: number): void {
    if (destroyed || document.visibilityState === "hidden") return;
    if (frozen) { last = now; frame = requestAnimationFrame(tick); return; }
    const dt = last === undefined ? 0 : Math.min(.1, (now - last) / 1000);
    last = now;
    if (active) advance(dt);
    draw();
    frame = requestAnimationFrame(tick);
  }

  function performSelection(index: number): void {
    selected = index;
    correct = index === trial!.correctSlot;
    session = answerSearch2(session!, correct);
    phase = "feedback";
    elapsed = 0;
    feedbackTurnQ0 = undefined;
    dragging = false;
    previous = undefined;
    resetAt = undefined;
  }

  function select(event: PointerEvent): void {
    if (phase !== "answer" || !record || !trial || !event.isPrimary) return;
    const b = canvas.getBoundingClientRect();
    const index = hitTest((event.clientX - b.left) * canvas.width / b.width, (event.clientY - b.top) * canvas.height / b.height, record);
    if (index === undefined) return;
    performSelection(index);
  }

  let previous: { x: number; y: number } | undefined;
  function onPadPointerDown(e: PointerEvent): void {
    if (!e.isPrimary || phase === "feedback") return;
    dragging = true;
    pad.classList.add("active");
    resetAt = undefined;
    previous = { x: e.clientX, y: e.clientY };
    pad.setPointerCapture(e.pointerId);
  }
  function onPadPointerMove(e: PointerEvent): void {
    if (!dragging || !previous) return;
    qManual = applyDrag(qManual, e.clientX - previous.x, e.clientY - previous.y);
    previous = { x: e.clientX, y: e.clientY };
  }
  function onPadEnd(): void { dragging = false; previous = undefined; pad.classList.remove("active"); }
  function onPadKeydown(e: KeyboardEvent): void {
    if (phase === "feedback") return;
    const d = KEY_ROTATE_DEG;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "ArrowDown") {
      qManual = applyDrag(qManual, e.key === "ArrowRight" ? d : e.key === "ArrowLeft" ? -d : 0, e.key === "ArrowDown" ? d : e.key === "ArrowUp" ? -d : 0);
      e.preventDefault();
    }
  }
  function onWindowKeydown(e: KeyboardEvent): void {
    if (e.key !== " ") return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "BUTTON" || target === pad)) return;
    pause.click();
    e.preventDefault();
  }

  pad.addEventListener("pointerdown", onPadPointerDown);
  pad.addEventListener("pointermove", onPadPointerMove);
  pad.addEventListener("pointerup", onPadEnd);
  pad.addEventListener("pointercancel", onPadEnd);
  pad.addEventListener("keydown", onPadKeydown);
  canvas.addEventListener("pointerdown", select);
  window.addEventListener("keydown", onWindowKeydown);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  copy();
  frame = requestAnimationFrame(tick);

  function playQuestion(incomingSession: Search2Session, incomingQuestionNumber: number, incomingTotal: number): Promise<FlowerGaborSearch2PlayResult> {
    return new Promise((resolve) => {
      session = incomingSession;
      questionNumber = incomingQuestionNumber;
      total = incomingTotal;
      resolveCurrent = resolve;
      setupTrial();
      phase = "reveal";
      tau = 0;
      curtain = 1;
      active = true;
    });
  }

  function setFrozen(value: boolean): void { frozen = value; }

  function setVideoShouldMistake(value: boolean): void { videoShouldMistake = value; }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (frame !== undefined) cancelAnimationFrame(frame);
    observer.disconnect();
    pad.removeEventListener("pointerdown", onPadPointerDown);
    pad.removeEventListener("pointermove", onPadPointerMove);
    pad.removeEventListener("pointerup", onPadEnd);
    pad.removeEventListener("pointercancel", onPadEnd);
    pad.removeEventListener("keydown", onPadKeydown);
    canvas.removeEventListener("pointerdown", select);
    window.removeEventListener("keydown", onWindowKeydown);
  }

  return { element: root, playQuestion, setFrozen, setVideoShouldMistake, destroy };
}
