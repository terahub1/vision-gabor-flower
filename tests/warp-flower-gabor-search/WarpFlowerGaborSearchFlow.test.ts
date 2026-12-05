import { describe, expect, it } from "vitest";
import {
  afterSearch, afterWarp, createWarpFlowerGaborSearchFlow, quitWarpFlowerGaborSearchFlow,
} from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchFlow";
import { ROUND_COUNT, WARP_DURATION_S, MODE_TITLE, PAUSE_PROMPT } from "../../src/warp-flower-gabor-search/WarpFlowerGaborSearchConstants";

describe("ワープ × Flower × GABOR探し：流れ", () => {
  it("starts at warp round 1 and alternates warp/search for all 10 rounds, ending finished", () => {
    let flow = createWarpFlowerGaborSearchFlow();
    expect(flow.phase).toEqual({ kind: "warp", round: 1 });
    for (let round = 1; round <= ROUND_COUNT; round++) {
      expect(flow.phase).toEqual({ kind: "warp", round });
      flow = afterWarp(flow);
      expect(flow.phase).toEqual({ kind: "search", round });
      flow = afterSearch(flow, round % 2 === 0);
    }
    expect(flow.phase).toEqual({ kind: "finished" });
    expect(flow.answeredCount).toBe(ROUND_COUNT);
    expect(flow.correctCount).toBe(5);
  });

  it("counts correct answers and leaves phase unchanged when called from the wrong phase", () => {
    let flow = createWarpFlowerGaborSearchFlow();
    expect(afterSearch(flow, true)).toBe(flow); // still in "warp": no-op
    flow = afterWarp(flow);
    expect(afterWarp(flow)).toBe(flow); // already in "search": no-op
    flow = afterSearch(flow, true);
    expect(flow.correctCount).toBe(1);
    expect(flow.answeredCount).toBe(1);
  });

  it("quitting mid-session jumps straight to finished and keeps the answered/correct counts so far", () => {
    let flow = createWarpFlowerGaborSearchFlow();
    flow = afterWarp(flow);
    flow = afterSearch(flow, true);
    flow = afterWarp(flow);
    const quit = quitWarpFlowerGaborSearchFlow(flow);
    expect(quit.phase).toEqual({ kind: "finished" });
    expect(quit.answeredCount).toBe(1);
    expect(quit.correctCount).toBe(1);
  });

  it("defines the round count, warp duration, and mode copy", () => {
    expect(ROUND_COUNT).toBe(10);
    expect(WARP_DURATION_S).toBe(15);
    expect(MODE_TITLE).toBe("ワープ × Flower × GABOR探し");
    expect(PAUSE_PROMPT).toBe("すこし休けいする？");
  });
});
