import { EASE_TIME_CONSTANT_S, INITIAL_ROLL, INITIAL_YAW, MAX_FRAME_DT_S, PITCH_AMPLITUDE_RAD, PITCH_CENTER_RAD, PITCH_PERIOD_S, PULSE_AMPLITUDE, PULSE_PERIOD_S, ROLL_SPEED_RAD_PER_S, YAW_SPEED_RAD_PER_S } from "./FlowerVisionConstants";

export type FlowerVisionMode = "A" | "B" | "C";
export interface FlowerVisionMotion { motionTime: number; motionFactor: number; pulseFactor: number; mode: FlowerVisionMode; paused: boolean; }
export interface FlowerVisionPose { yaw: number; pitch: number; roll: number; scale: number; }
export function createFlowerVisionMotion(mode: FlowerVisionMode = "B"): FlowerVisionMotion { return { motionTime: 0, motionFactor: 0, pulseFactor: 0, mode, paused: false }; }
export function updateFlowerVisionMotion(state: FlowerVisionMotion, elapsedSeconds: number): FlowerVisionMotion {
  const dt = Math.max(0, Math.min(MAX_FRAME_DT_S, elapsedSeconds));
  const motionTarget = state.paused || state.mode === "A" ? 0 : 1;
  const pulseTarget = state.mode === "C" ? 1 : 0;
  const k = 1 - Math.exp(-dt / EASE_TIME_CONSTANT_S);
  const smooth = (value: number, target: number) => Math.abs(target - (value + (target - value) * k)) < 0.001 ? target : value + (target - value) * k;
  const motionFactor = smooth(state.motionFactor, motionTarget);
  const pulseFactor = smooth(state.pulseFactor, pulseTarget);
  return { ...state, motionFactor, pulseFactor, motionTime: state.motionTime + dt * motionFactor };
}
export function flowerVisionPose(state: FlowerVisionMotion): FlowerVisionPose {
  const t = state.motionTime;
  return { yaw: INITIAL_YAW + YAW_SPEED_RAD_PER_S * t, roll: INITIAL_ROLL + ROLL_SPEED_RAD_PER_S * t, pitch: PITCH_CENTER_RAD + PITCH_AMPLITUDE_RAD * Math.sin(2 * Math.PI * t / PITCH_PERIOD_S), scale: 1 + PULSE_AMPLITUDE * state.pulseFactor * Math.sin(2 * Math.PI * t / PULSE_PERIOD_S) };
}
