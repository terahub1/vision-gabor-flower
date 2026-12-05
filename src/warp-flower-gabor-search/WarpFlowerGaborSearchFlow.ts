import { ROUND_COUNT } from "./WarpFlowerGaborSearchConstants";

export type WarpFlowerGaborSearchPhase =
  | { kind: "warp"; round: number }
  | { kind: "search"; round: number }
  | { kind: "finished" };

export interface WarpFlowerGaborSearchFlow {
  phase: WarpFlowerGaborSearchPhase;
  /** 答えた問題の数(さがし２に正解・不正解どちらかで答えた回数)。 */
  answeredCount: number;
  correctCount: number;
}

export function createWarpFlowerGaborSearchFlow(): WarpFlowerGaborSearchFlow {
  return { phase: { kind: "warp", round: 1 }, answeredCount: 0, correctCount: 0 };
}

/** ワープが終わった(15秒経過した)ときに呼ぶ。同じ回のさがし２へ進む。 */
export function afterWarp(flow: WarpFlowerGaborSearchFlow): WarpFlowerGaborSearchFlow {
  if (flow.phase.kind !== "warp") return flow;
  return { ...flow, phase: { kind: "search", round: flow.phase.round } };
}

/** さがし２の1問に答えたときに呼ぶ。10回目ならおわり、それ以外は次のワープへ。 */
export function afterSearch(flow: WarpFlowerGaborSearchFlow, correct: boolean): WarpFlowerGaborSearchFlow {
  if (flow.phase.kind !== "search") return flow;
  const round = flow.phase.round;
  const answeredCount = flow.answeredCount + 1;
  const correctCount = flow.correctCount + (correct ? 1 : 0);
  if (round >= ROUND_COUNT) return { phase: { kind: "finished" }, answeredCount, correctCount };
  return { phase: { kind: "warp", round: round + 1 }, answeredCount, correctCount };
}

/** 「やめる」が押されたときに呼ぶ。答えた数・正解数はそのまま残し、おわりへ進む。 */
export function quitWarpFlowerGaborSearchFlow(flow: WarpFlowerGaborSearchFlow): WarpFlowerGaborSearchFlow {
  return { ...flow, phase: { kind: "finished" } };
}
