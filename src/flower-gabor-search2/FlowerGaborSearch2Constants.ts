export interface Pose { yaw: number; pitch: number; roll: number; scale: number; }
export const CANDIDATE_COUNT = 30;
export const CANDIDATE_SIGMA_DEG = 6;
export const LATITUDE_OPTIONS_DEG = [0, 20, 40] as const;
export const FALLBACK_LATITUDE_DEG = 20;
export const DENSITY_LABELS: Record<number, string> = { 2: "円(42)", 3: "円(92)", 4: "円(162)" };
export const STRIPE_PATTERNS = [
  { id: "A", wavelengthSigmas: 2.5, phaseDeg: 0, stripes: 1 },
  { id: "B", wavelengthSigmas: 2.0, phaseDeg: 180, stripes: 2 },
  { id: "C", wavelengthSigmas: 1.2, phaseDeg: 0, stripes: 3 },
  { id: "D", wavelengthSigmas: 0.9, phaseDeg: 180, stripes: 4 },
] as const;
export const ORIENTATIONS_DEG = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165] as const;
export const SEARCH2_SPEED_OPTIONS = [{ multiplier: 1.0, label: "ゆっくり" }, { multiplier: 1.8, label: "ふつう" }, { multiplier: 2.5, label: "はやい" }] as const;
export const MAX_SEARCH2_SPEED_MULTIPLIER = 2.5;
export const PAD_DIAMETER_CSS_PX = 112;
export const PAD_DIAMETER_NARROW_CSS_PX = 112;
export const PAD_NARROW_BELOW_CSS_PX = 480;
export const PAD_GAP_CSS_PX = 48;
export const PAD_GAP_NARROW_CSS_PX = 24;
export const PAD_MARGIN_CSS_PX = 16;
export const PAD_ACTIVE_BORDER_COLOR = "#8FA6D9";
export const SETTING_GROUP_LABELS: Record<"latitude" | "speed" | "frequency", string> = { latitude: "ばしょ", speed: "はやさ", frequency: "せんの こまかさ" };
export const NEXT_TRIAL_NOTICE = "つぎの もんだいから かわるよ";
export const NOTICE_S = 1.5;
export const GABOR_APPEAR_DELAY_S = 3;
export const GABOR_FADE_IN_S = 0.8;
export const INTRO_MESSAGE = "よく みててね";
export const FINISH_SCORE_TEXT = (correct: number, total: number): string => `${total}もん中 ${correct}もん せいかい`;
export interface MessageStyle { fontSizeCssPx: number; fontWeight: "normal" | "bold"; color: string; }
export const MESSAGE_STYLES: Record<"prompt" | "correct" | "wrong" | "notice" | "progress" | "finishTitle" | "finishScore", MessageStyle> = {
  prompt: { fontSizeCssPx: 22, fontWeight: "bold", color: "#F2F5FB" },
  correct: { fontSizeCssPx: 30, fontWeight: "bold", color: "#9FE1CB" },
  wrong: { fontSizeCssPx: 24, fontWeight: "bold", color: "#F2F5FB" },
  notice: { fontSizeCssPx: 16, fontWeight: "normal", color: "#DDE4F2" },
  progress: { fontSizeCssPx: 16, fontWeight: "normal", color: "#C7CEDC" },
  finishTitle: { fontSizeCssPx: 22, fontWeight: "bold", color: "#F2F5FB" },
  finishScore: { fontSizeCssPx: 30, fontWeight: "bold", color: "#9FE1CB" },
};
export const MESSAGE_AREA_HEIGHT_CSS_PX = 40;
export const DRAG_DEG_PER_CSS_PX = 1.0;
export const DRAG_HOLD_DOWN_S = 0.2;
export const DRAG_HOLD_UP_S = 0.6;
export const MANUAL_RESET_S = 0.6;
export const KEY_ROTATE_DEG = 10;
export const SEARCH2_CONTRAST = 0.8;
export const SAMPLE_FOLLOW_MIN_MU = 0.35;
export const SAMPLE_FOLLOW_TIME_CONSTANT_S = 0.6;
export const MOVING_LAYER_MAX_SAMPLES = 90_000;
export const SAMPLE2_BAND_RATIO = 1.15;
export const SAMPLE2_BAND_MARGIN_CSS_PX = 16;
/** 止まっている（姿勢が変わらない）とみなす、自動回転の保持係数(hold)のしきい値。 */
export const STOPPED_HOLD_THRESHOLD = 0.02;
export const FEEDBACK_RING_S = 0.3;
export const FOCUS_TURN_S = 1.2;
export const FOCUS_HOLD_S = 1.5;
export const FOCUS_HOLD_DOWN_S = 0.2;

// 30個の向き（始めの姿勢での見た目の座標。x＝右、y＝上、z＝手前。0番が正面の中心）。球面上の反発で並べた値。
// 最も近い角度36.75°。各行は使う前に正規化する。
export const CANDIDATE_DIRECTIONS: readonly (readonly [number, number, number])[] = [
  [0.0000, 0.0000, 1.0000],
  [-0.3645, 0.5117, 0.7780],
  [0.2875, 0.5682, 0.7711],
  [-0.4995, -0.3531, 0.7911],
  [-0.1061, 0.9537, 0.2813],
  [0.5864, -0.1886, 0.7877],
  [-0.8299, 0.1237, 0.5441],
  [0.5164, 0.8377, 0.1775],
  [0.0962, -0.6691, 0.7369],
  [-0.6908, 0.6951, 0.1993],
  [0.8168, 0.3147, 0.4836],
  [-0.8782, -0.4448, 0.1758],
  [0.1945, 0.9029, -0.3833],
  [0.6183, -0.7030, 0.3514],
  [-0.9733, 0.2024, -0.1083],
  [0.8834, 0.4347, -0.1748],
  [-0.3990, -0.8518, 0.3395],
  [-0.4368, 0.8153, -0.3802],
  [0.9707, -0.2108, 0.1155],
  [-0.8132, -0.3399, -0.4724],
  [0.5277, 0.4614, -0.7132],
  [0.1379, -0.9905, 0.0005],
  [-0.6754, 0.2894, -0.6783],
  [0.8301, -0.1254, -0.5433],
  [-0.4425, -0.8322, -0.3341],
  [-0.0893, 0.4324, -0.8972],
  [0.6464, -0.6888, -0.3281],
  [-0.3303, -0.2642, -0.9061],
  [0.3142, -0.1545, -0.9367],
  [0.1030, -0.7301, -0.6756],
];
