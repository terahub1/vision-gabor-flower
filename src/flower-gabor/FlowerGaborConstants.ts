export const GABOR_WAVELENGTH_DEG = 5;
export const GABOR_SIGMA_DEG = 5;
export const GABOR_CUTOFF_SIGMAS = 3;
export const GABOR_CONTRAST = 0.5;
export const GABOR_PHASE_DEG = 0;
export const GABOR_LONGITUDE_DEG = -28.65;
export const LATITUDE_OPTIONS_DEG = [0, 20, 40, 60, 80] as const;
export const DEFAULT_LATITUDE_DEG = 20;
export const ORIENTATION_OPTIONS = [
  { degrees: 0, label: "｜", ariaLabel: "たてじま" },
  { degrees: 135, label: "／", ariaLabel: "みぎあがり" },
  { degrees: 90, label: "―", ariaLabel: "よこじま" },
  { degrees: 45, label: "＼", ariaLabel: "みぎさがり" },
] as const;
export const DEFAULT_ORIENTATION_DEG = 0;
export const SPEED_OPTIONS = [
  { multiplier: 0.5, label: "ゆっくり" },
  { multiplier: 1, label: "ふつう" },
  { multiplier: 1.5, label: "すこしはやい" },
] as const;
export const DEFAULT_SPEED_MULTIPLIER = 1;
export const MAX_SPEED_MULTIPLIER = 1.5;
export const LIMB_FADE_ENABLED = true;
export const LIMB_FADE_MU = 0.3;
export const TRANSITION_HALF_S = 0.4;
export const START_SEARCH_MAX_S = 120;
export const START_SEARCH_STEP_S = 0.1;
export const PATCH_BOUNDARY_SAMPLES = 24;
