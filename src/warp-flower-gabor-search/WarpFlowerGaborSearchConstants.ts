export const MODE_TITLE = "ワープ × Flower × GABOR探し";
export const WARP_DURATION_S = 15;
export const ROUND_COUNT = 10;
export const PAUSE_PROMPT = "すこし休けいする？";
export const STOP_BUTTON_LABEL = "一時停止／やめる";
export const CONTINUE_LABEL = "つづける";
export const QUIT_LABEL = "やめる";
export const FIXATION_DIAMETER_CSS_PX = 8;
export const RANDOM_MODE_NOTICE = "🎲 ランダム中：見る画面ごとに設定が変わります";
export const CURSOR_HIDE_AFTER_MS = 2000;
export const WARP_CHANT_MESSAGE = "おまじないのフレーズ『私のお目目さん、いつもありがとう』と唱えながら、赤い点を見つめましょう。";
/**
 * このモード専用の「まん中のもようの速さ」の範囲(revision4)。宇宙ワープ本体の
 * `WARP_GABOR_MATCH_SETTING_RANGES.layerASpeedScale`(0.6〜1.0)は変更しない。
 * 「ランダム」で選ぶ範囲は宇宙ワープのrerollがそのまま使う(0.6〜1.0)ので変わらない。
 * 手で選んだときだけ、この範囲(0.3〜1.0・5%刻み)の値を選べる。
 */
export const WARP_LAYER_A_SPEED_MANUAL_RANGE = { min: 0.3, max: 1, step: 0.05 } as const;
