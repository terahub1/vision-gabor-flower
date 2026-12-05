import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const roots = ["src", "dist"];
const textExtensions = new Set([".ts", ".css", ".html", ".js", ".json", ".svg"]);
const failures = [];

for (const root of roots) {
  for (const file of await walk(root)) {
    if (!textExtensions.has(extname(file))) continue;
    const rawText = await readFile(file, "utf8");
    const text = rawText.replaceAll("http://www.w3.org/2000/svg", "");
    assertAbsent(file, text, /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/, "外部通信API");
    assertAbsent(file, text, /https?:\/\//, "外部URL");
    assertAbsent(file, text, /setInterval\s*\(|\bblink\b|strobe|ストロボ|点滅/i, "周期的な点滅処理");
    assertAbsent(file, text, /trackingAccuracy|追跡成功|追従精度|追跡精度|眼球運動測定/i, "運動能力を示唆する表現");
    assertNoAffirmativeMedicalClaim(file, text);
    if (extname(file) === ".css") {
      assertAbsent(file, text, /animation[^;]*(infinite|alternate|steps\s*\()/i, "反復CSSアニメーション");
    }
  }
}

const css = await readFile("src/styles/main.css", "utf8");
assertPresent("src/styles/main.css", css, /\.button\s*\{[^}]*min-height:\s*(4[4-9]|[5-9]\d|\d{3,})px/s, "ボタンの44px以上の高さ");

const warpFlowerGaborSearchScreen = await readFile("src/app/WarpFlowerGaborSearchScreen.ts", "utf8");
assertPresent("src/app/WarpFlowerGaborSearchScreen.ts", warpFlowerGaborSearchScreen, /wfgs-stop/, "停止ボタン(wfgs-stop)");

const main = await readFile("src/main.ts", "utf8");
assertAbsent("src/main.ts", main, /videoMode/, "動画モードを開く仕組み");

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log("Safety check passed: 通信、点滅、停止導線、動画モード非搭載を確認しました。");
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else files.push(path);
  }
  return files;
}

function assertAbsent(file, text, pattern, label) {
  if (pattern.test(text)) failures.push(`${relative(".", file)}: ${label}が見つかりました`);
}

/**
 * 「近視が治る」「視力が回復する」等の断定的な医学効能表現は禁止。
 * ただし、すぐ後ろに「保証するものではありません」等の打ち消しが続く場合（注意書き）は許可する。
 */
function assertNoAffirmativeMedicalClaim(file, text) {
  const claimPattern = /近視が治る|視力(?:が|の)(?:良く|よく|回復)|近視の改善|屈折度|眼軸長/g;
  const negationNearby = /^(?:(?!。).){0,20}(?:保証|目的と)?[^。]{0,10}(?:ではありません|ではない|わけではありません|を示すものではありません)/;
  let match;
  while ((match = claimPattern.exec(text))) {
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 40);
    if (!negationNearby.test(after)) {
      failures.push(`${relative(".", file)}: 医学的効能を示唆する表現が見つかりました（「${match[0]}」）`);
      break;
    }
  }
}

function assertPresent(file, text, pattern, label) {
  if (!pattern.test(text)) failures.push(`${file}: ${label}を確認できませんでした`);
}
