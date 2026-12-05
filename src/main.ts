import "./styles/main.css";
import { createButton } from "./app/screenTypes";

const start = document.querySelector<HTMLElement>("#app");
if (!start) throw new Error("アプリの表示先が見つかりません。");

const main = document.createElement("main");
main.id = "start";
main.innerHTML = `
  <h1>ワープ × Flower × GABOR探し</h1>
  <p>宇宙をワープしたあと、回る球の上から、お手本と同じしま模様（ガボール）をさがすゲームです。</p>
  <p class="note">このアプリは見え方を楽しむ実験的なゲームです。近視を治す医学的効果を示すものではありません。画面を長く見続けず、ときどき遠くを見て目を休めてください。</p>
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
