import { FINISH_SCORE_TEXT, MESSAGE_STYLES, type MessageStyle } from "../flower-gabor-search2/FlowerGaborSearch2Constants";
import { createFlowerGaborSearch2Stage } from "../flower-gabor-search2/FlowerGaborSearch2Stage";
import { createSearch2Session, type Search2Session } from "../flower-gabor-search2/FlowerGaborSearch2Trials";
import {
  afterSearch, afterWarp, createWarpFlowerGaborSearchFlow, quitWarpFlowerGaborSearchFlow, type WarpFlowerGaborSearchFlow,
} from "../warp-flower-gabor-search/WarpFlowerGaborSearchFlow";
import {
  CONTINUE_LABEL, MODE_TITLE, PAUSE_PROMPT, QUIT_LABEL, ROUND_COUNT, WARP_DURATION_S,
} from "../warp-flower-gabor-search/WarpFlowerGaborSearchConstants";
import { createWarpFlowerGaborSearchWarpStage } from "../warp-flower-gabor-search/WarpFlowerGaborSearchWarpStage";
import { pickMistakeRounds } from "../warp-flower-gabor-search/WarpFlowerGaborSearchVideo";
import { BGM_END_FADE_S, createBgmPlayer } from "../warp-flower-gabor-search/WarpFlowerGaborSearchBgm";
import { createButton } from "./screenTypes";

function applyMessageStyle(el: HTMLElement, style: MessageStyle): void {
  el.style.fontSize = `${style.fontSizeCssPx}px`;
  el.style.fontWeight = style.fontWeight;
  el.style.color = style.color;
}

const VIDEO_FINISH_BUTTON_DELAY_MS = 3_000;

export function openWarpFlowerGaborSearch(home: HTMLElement, options: { videoMode?: boolean } = {}): void {
  if (!home.isConnected || document.querySelector("#mirutore-warp-flower-gabor-search")) return;
  const videoMode = options.videoMode ?? false;
  const dialog = document.createElement("dialog");
  dialog.id = "mirutore-warp-flower-gabor-search";
  dialog.setAttribute("aria-label", videoMode ? `${MODE_TITLE}（動画モード）` : MODE_TITLE);
  dialog.innerHTML = `<style>
    #mirutore-warp-flower-gabor-search{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#0b0c10;color:#e8e8ec;font:16px/1.4 system-ui,sans-serif;overflow:hidden}
    #mirutore-warp-flower-gabor-search *{box-sizing:border-box}
    #mirutore-warp-flower-gabor-search button{min-height:48px;padding:0 16px;border:2px solid #9aa0aa;border-radius:12px;background:#1b1d24;color:#e8e8ec;font:inherit;cursor:pointer}
    #mirutore-warp-flower-gabor-search button:focus-visible{outline:3px solid #7ecbff;outline-offset:3px}
    #mirutore-warp-flower-gabor-search .wfgs-slot{position:absolute;inset:0}
    #mirutore-warp-flower-gabor-search .wfgs-stop{position:fixed;right:16px;bottom:16px;z-index:40}
    #mirutore-warp-flower-gabor-search .fgs2-stage footer .row.controls{padding-right:104px}
    #mirutore-warp-flower-gabor-search .wfgs-bgm{position:fixed;top:8px;left:8px;z-index:40;min-height:44px;padding:0 12px;font-size:14px}
    #mirutore-warp-flower-gabor-search .wfgs-bgm[hidden]{display:none}
    #mirutore-warp-flower-gabor-search .wfgs-pause{position:fixed;inset:0;z-index:50;background:rgba(11,12,16,.85);display:flex;align-items:center;justify-content:center;padding:16px}
    #mirutore-warp-flower-gabor-search .wfgs-pause[hidden]{display:none}
    #mirutore-warp-flower-gabor-search .wfgs-pause-panel{background:#1b1d24;border:1px solid #444b57;border-radius:16px;padding:24px;max-width:360px;text-align:center}
    #mirutore-warp-flower-gabor-search .wfgs-pause-panel .row{display:flex;gap:12px;justify-content:center;margin-top:16px;flex-wrap:wrap}
    #mirutore-warp-flower-gabor-search .wfgs-finish{position:fixed;inset:0;z-index:30;background:#0b0c10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center}
    #mirutore-warp-flower-gabor-search .wfgs-finish[hidden]{display:none}
    #mirutore-warp-flower-gabor-search .wfgs-finish .row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
    #mirutore-warp-flower-gabor-search .wfgs-finish .row[hidden]{display:none}
    #mirutore-warp-flower-gabor-search .wfgs-finish-lead{max-width:28rem;line-height:1.7}
    #mirutore-warp-flower-gabor-search .wfgs-video-intro{position:fixed;inset:0;z-index:30;background:#0b0c10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center}
    #mirutore-warp-flower-gabor-search .wfgs-video-intro[hidden]{display:none}
    #mirutore-warp-flower-gabor-search .wfgs-video-intro p{max-width:28rem;line-height:1.7;margin:0}
    #mirutore-warp-flower-gabor-search .wfgs-video-intro .row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
    /* 動画モード中は録画にマウスカーソル・キャレット・文字選択が映らないようにする(宇宙ワープの動画モードと同じ)。 */
    #mirutore-warp-flower-gabor-search.wfgs-video-playing,#mirutore-warp-flower-gabor-search.wfgs-video-playing *{cursor:none !important;caret-color:transparent;user-select:none;-webkit-user-select:none}
    #mirutore-warp-flower-gabor-search.wfgs-video-playing *:focus,#mirutore-warp-flower-gabor-search.wfgs-video-playing *:focus-visible{outline:none}
  </style>
  <div class="wfgs-slot"></div>
  <div class="wfgs-pause" hidden><div class="wfgs-pause-panel"><p>${PAUSE_PROMPT}</p><div class="row"></div></div></div>
  <div class="wfgs-finish" hidden>
    <p class="wfgs-finish-title"></p>
    <p class="wfgs-finish-score"></p>
    <p class="wfgs-finish-lead">画面から目をはなして、ひと休みしよう。</p>
    <div class="row"></div>
  </div>
  <div class="wfgs-video-intro" hidden>
    <h1 style="margin:0;font-size:22px">${MODE_TITLE}（動画モード）</h1>
    <p>「${MODE_TITLE}」を自動でプレイします。録画用です。記録は保存しません。やめるときは Esc キーを押してください。</p>
    <div class="row"></div>
  </div>`;
  const slot = dialog.querySelector<HTMLElement>(".wfgs-slot")!;
  const pauseOverlay = dialog.querySelector<HTMLElement>(".wfgs-pause")!;
  const pauseActions = dialog.querySelector<HTMLElement>(".wfgs-pause .row")!;
  const finish = dialog.querySelector<HTMLElement>(".wfgs-finish")!;
  const finishTitle = dialog.querySelector<HTMLElement>(".wfgs-finish-title")!;
  const finishScore = dialog.querySelector<HTMLElement>(".wfgs-finish-score")!;
  const finishActions = dialog.querySelector<HTMLElement>(".wfgs-finish .row")!;
  const videoIntro = dialog.querySelector<HTMLElement>(".wfgs-video-intro")!;
  const videoIntroActions = dialog.querySelector<HTMLElement>(".wfgs-video-intro .row")!;
  applyMessageStyle(finishTitle, MESSAGE_STYLES.finishTitle);
  applyMessageStyle(finishScore, MESSAGE_STYLES.finishScore);

  const warpStage = createWarpFlowerGaborSearchWarpStage({ showAdjustButton: !videoMode });
  const searchStage = createFlowerGaborSearch2Stage({ showSettingsButton: !videoMode, videoMode });

  let closed = false;
  let paused = false;
  let runToken = 0;
  let flow: WarpFlowerGaborSearchFlow = createWarpFlowerGaborSearchFlow();
  let session: Search2Session = createSearch2Session();
  let videoFinishTimer: ReturnType<typeof setTimeout> | undefined;

  // --- BGM：ふつうのプレイ・動画モードの両方で流す(ほかのモードには付けない) -------------------
  let bgmEnabled = true;
  let bgmAutoplayBlocked = false;
  const bgmButton = createButton("♪ BGM オン", () => toggleBgm());
  bgmButton.className = "wfgs-bgm";
  bgmButton.setAttribute("aria-pressed", "true");
  bgmButton.hidden = new URLSearchParams(location.search).get("bgmButton") === "hide";
  dialog.append(bgmButton);
  const bgmPlayer = createBgmPlayer({
    onAutoplayBlocked: () => { bgmAutoplayBlocked = true; updateBgmButton(); },
  });
  function updateBgmButton(): void {
    if (bgmAutoplayBlocked) {
      bgmButton.textContent = "♪ BGM をながす";
      bgmButton.setAttribute("aria-pressed", "false");
      return;
    }
    bgmButton.textContent = bgmEnabled ? "♪ BGM オン" : "♪ BGM オフ";
    bgmButton.setAttribute("aria-pressed", String(bgmEnabled));
  }
  function toggleBgm(): void {
    if (bgmAutoplayBlocked) {
      bgmAutoplayBlocked = false;
      bgmPlayer.resume();
      updateBgmButton();
      return;
    }
    bgmEnabled = !bgmEnabled;
    bgmPlayer.setEnabled(bgmEnabled);
    updateBgmButton();
  }
  function onBgmKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== "m") return;
    toggleBgm();
  }
  window.addEventListener("keydown", onBgmKeydown);

  function showStage(which: "warp" | "search" | "none"): void {
    slot.replaceChildren(...(which === "warp" ? [warpStage.element] : which === "search" ? [searchStage.element] : []));
  }

  function close(): void {
    if (closed) return;
    closed = true;
    if (videoFinishTimer !== undefined) clearTimeout(videoFinishTimer);
    window.removeEventListener("keydown", onBgmKeydown);
    bgmPlayer.destroy();
    warpStage.destroy();
    searchStage.destroy();
    dialog.close();
    dialog.remove();
    home.querySelector<HTMLButtonElement>("button")?.focus();
  }

  function openPause(): void {
    if (videoMode || paused || !finish.hidden) return;
    warpStage.closeAdjustPanelIfOpen();
    paused = true;
    warpStage.setFrozen(true);
    searchStage.setFrozen(true);
    bgmPlayer.pause();
    pauseActions.replaceChildren(
      createButton(CONTINUE_LABEL, closePause),
      createButton(QUIT_LABEL, quitToFinish),
    );
    pauseOverlay.hidden = false;
  }
  function closePause(): void {
    if (!paused) return;
    paused = false;
    warpStage.setFrozen(false);
    searchStage.setFrozen(false);
    bgmPlayer.resume();
    pauseOverlay.hidden = true;
  }
  function quitToFinish(): void {
    paused = false;
    pauseOverlay.hidden = true;
    runToken++;
    flow = quitWarpFlowerGaborSearchFlow(flow);
    showFinish();
  }

  function showFinish(): void {
    showStage("none");
    bgmPlayer.fadeOutAndStop(BGM_END_FADE_S * 1000);
    finishTitle.textContent = "おつかれさま";
    if (flow.answeredCount > 0) {
      finishScore.hidden = false;
      finishScore.textContent = FINISH_SCORE_TEXT(flow.correctCount, flow.answeredCount);
    } else {
      finishScore.hidden = true;
    }
    finish.hidden = false;
  }

  if (!videoMode) {
    finishActions.append(
      createButton("もういちど", () => { void runFlow(); }),
      createButton("ホームへ", close),
    );
    const stopButton = createButton("一時停止／やめる", openPause);
    stopButton.className = "wfgs-stop";
    dialog.append(stopButton);
  }

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (videoMode) { close(); return; }
    if (warpStage.closeAdjustPanelIfOpen()) return;
    if (!finish.hidden) { close(); return; }
    openPause();
  });
  document.body.append(dialog);
  dialog.showModal();

  async function runFlow(): Promise<void> {
    const token = ++runToken;
    warpStage.setFrozen(false);
    searchStage.setFrozen(false);
    bgmPlayer.start();
    flow = createWarpFlowerGaborSearchFlow();
    session = createSearch2Session();
    finish.hidden = true;
    while (flow.phase.kind !== "finished") {
      if (closed || token !== runToken) return;
      if (flow.phase.kind === "warp") {
        showStage("warp");
        await warpStage.play(WARP_DURATION_S * 1000);
        if (closed || token !== runToken) return;
        flow = afterWarp(flow);
      } else {
        showStage("search");
        const result = await searchStage.playQuestion(session, flow.phase.round, ROUND_COUNT);
        if (closed || token !== runToken) return;
        session = result.session;
        flow = afterSearch(flow, result.correct);
      }
    }
    if (closed || token !== runToken) return;
    showFinish();
  }

  async function runVideoFlow(): Promise<void> {
    const token = ++runToken;
    const mistakeRounds = pickMistakeRounds();
    flow = createWarpFlowerGaborSearchFlow();
    session = createSearch2Session();
    while (flow.phase.kind !== "finished") {
      if (closed || token !== runToken) return;
      if (flow.phase.kind === "warp") {
        showStage("warp");
        await warpStage.play(WARP_DURATION_S * 1000);
        if (closed || token !== runToken) return;
        flow = afterWarp(flow);
      } else {
        showStage("search");
        searchStage.setVideoShouldMistake(mistakeRounds.includes(flow.phase.round));
        const result = await searchStage.playQuestion(session, flow.phase.round, ROUND_COUNT);
        if (closed || token !== runToken) return;
        session = result.session;
        flow = afterSearch(flow, result.correct);
      }
    }
    if (closed || token !== runToken) return;
    showFinish();
    finishActions.hidden = true;
    videoFinishTimer = setTimeout(() => {
      videoFinishTimer = undefined;
      if (closed) return;
      finishActions.hidden = false;
      finishActions.replaceChildren(createButton("ホームへ", close));
    }, VIDEO_FINISH_BUTTON_DELAY_MS);
  }

  if (videoMode) {
    videoIntroActions.append(
      createButton("はじめる", () => {
        videoIntro.hidden = true;
        dialog.classList.add("wfgs-video-playing");
        (document.activeElement as HTMLElement | null)?.blur?.();
        bgmPlayer.start();
        void runVideoFlow();
      }),
      createButton("ホームへ", close),
    );
    videoIntro.hidden = false;
  } else {
    void runFlow();
  }
}
