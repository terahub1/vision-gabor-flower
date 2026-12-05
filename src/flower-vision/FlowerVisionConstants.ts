export const DENSITY_OPTIONS = [
  { frequency: 2, label: "42円" },
  { frequency: 3, label: "92円" },
  { frequency: 4, label: "162円" },
] as const;
export const DEFAULT_FREQUENCY = 3;
export const CIRCLE_SEGMENTS = 48;
export const SPHERE_RADIUS_RATIO = 0.40;
export const MAX_DEVICE_PIXEL_RATIO = 2;
export const CAMERA_DISTANCE = 4;
export const DEPTH_BUCKETS = 8;
export const ALPHA_MIN = 0.10;
export const ALPHA_MAX = 0.95;
export const ALPHA_GAMMA = 2.2;
export const LINE_WIDTH_MIN_CSS_PX = 0.8;
export const LINE_WIDTH_MAX_CSS_PX = 2.4;
export const LINE_COLOR_BACK: readonly [number, number, number] = [170, 185, 225];
export const LINE_COLOR_FRONT: readonly [number, number, number] = [230, 240, 255];
export const RIM_ALPHA = 0.25;
export const RIM_WIDTH_CSS_PX = 1;
export const RIM_COLOR: readonly [number, number, number] = [120, 140, 180];
export const BACKGROUND_COLOR = "#000000";
export const INITIAL_YAW = 0.5;
export const INITIAL_ROLL = 0.1;
export const YAW_SPEED_RAD_PER_S = 0.105;
export const ROLL_SPEED_RAD_PER_S = 0.031;
export const PITCH_CENTER_RAD = 0.35;
export const PITCH_AMPLITUDE_RAD = 0.25;
export const PITCH_PERIOD_S = 146;
export const PULSE_AMPLITUDE = 0.06;
export const PULSE_PERIOD_S = 10;
export const EASE_TIME_CONSTANT_S = 0.6;
export const MAX_FRAME_DT_S = 0.1;
