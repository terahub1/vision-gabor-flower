import "./styles/main.css";
import { createButton } from "./app/screenTypes";

const start = document.querySelector<HTMLElement>("#app");
if (!start) throw new Error("アプリの表示先が見つかりません。");

const main = document.createElement("main");
main.id = "start";
main.innerHTML = `
  <h1>視力回復できたらいいなツール</h1>
  <p>宇宙をワープ！<br>回転するフラワーオブライフの球体に浮かぶガボール模様から、お手本と同じしま模様を探そう！</p>
  <p>球体の回転、幾何学模様、ガボールパッチ。<br>さまざまな見え方を楽しみながら、自分の視覚の可能性を探ってみよう。</p>
  <p class="note">※このツールは、見え方や模様探しを楽しむための実験的なゲームです。<br>近視の改善や視力回復を保証する医学的なものではありません。<br>画面を長時間見続けず、ときどき遠くを見て目を休めてください。</p>
`;

const startButton = createButton("はじめる", async () => {
  try {
    const { openWarpFlowerGaborSearch } = await import("./app/WarpFlowerGaborSearchScreen");
    openWarpFlowerGaborSearch(main);
  } catch {
    window.alert("ゲームを開けませんでした。もう一度お試しください。");
  }
});
main.append(startButton);

start.replaceChildren(main);
