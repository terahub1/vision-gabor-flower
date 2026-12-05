# 視力回復できたらいいなツール

次のページで遊べます：https://terahub1.github.io/vision-gabor-flower/

宇宙をワープ！
回転するフラワーオブライフの球体に浮かぶガボール模様から、お手本と同じしま模様を探そう！

球体の回転、幾何学模様、ガボールパッチ。
さまざまな見え方を楽しみながら、自分の視覚の可能性を探ってみよう。

## 注意

※このツールは、見え方や模様探しを楽しむための実験的なゲームです。
近視の改善や視力回復を保証する医学的なものではありません。
画面を長時間見続けず、ときどき遠くを見て目を休めてください。

- 医療機器ではありません。
- 目の不調があるときは使わず、眼科医に相談してください。
- 光の点滅はありませんが、気分が悪くなったらすぐにやめてください。

## あそびかた

1. 「はじめる」を押すと、宇宙をワープする映像が流れます。
2. ワープが終わると、しま模様（ガボール）がついた球が回ってきて止まります。
3. 画面の上に出るお手本と同じしま模様を、球の上からタップしてさがします。
4. 正解すると次のお題に進み、何回かくり返したら終了画面になります。
5. 右下の停止ボタンはいつでも押せます。押すとすぐにやめられます。

## 動かしかた

```
npm install
npm run dev
```

ビルドする場合：

```
npm run build
```

`dist/` ができます。中のファイルをそのまま静的サーバーに置けば動きます。

安全チェック：

```
npm run check:safety
```

## しくみ

Vite + TypeScript で作られた、Canvas 2D 描画のみの静的サイトです。外部通信は行わず、データの保存もしません（個人データを送りません）。フラワーオブライフの球と 9 種類のガボール（しま模様パッチ）を Canvas 上に描いています。

## 参考文献

- Camilleri, R., Pavan, A., Ghin, F., Battaglini, L., & Campana, G. (2014). Improvement of uncorrected visual acuity and contrast sensitivity with perceptual learning and transcranial random noise stimulation in individuals with mild myopia. *Frontiers in Psychology*, 5, 1234. https://doi.org/10.3389/fpsyg.2014.01234
- Yan, F.-F., Zhou, J., Zhao, W., Li, M., Xi, J., Lu, Z.-L., & Huang, C.-B. (2015). Perceptual learning improves neural processing in myopic vision. *Journal of Vision*, 15(10), 12. https://doi.org/10.1167/15.10.12

これらは成人を対象とした研究です。このゲームはこれらの研究の手法を再現したものではなく、子どもへの効果も確認されていません。

## BGM

`public/bgm/` の 2 曲（`bgm-01.mp3`・`bgm-02.mp3`）は、作者が Suno の有料プランで作成したオリジナル曲です。

ゲーム中は 2 曲を交互にくり返し流します。左上の「♪ BGM」ボタンでオン／オフできます。

自分の曲に変えたいときは、`public/bgm/` の mp3 を差しかえ、`src/warp-flower-gabor-search/WarpFlowerGaborSearchBgm.ts` の `BGM_TRACK_NAMES` を書きかえてください。

## ライセンス

ソースコードは MIT License です（`LICENSE` を参照）。BGM の 2 曲は作者の作品で、MIT License の対象外です。このリポジトリのゲームの BGM として使う以外の再配布・利用はしないでください。
