<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/koma-js/koma/main/.github/assets/logo-horizontal-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/koma-js/koma/main/.github/assets/logo-horizontal-light.png" />
    <img src="https://raw.githubusercontent.com/koma-js/koma/main/.github/assets/logo-horizontal-light.png" alt="koma.js" width="300" />
  </picture>
</p>

# koma

初心者でもかんたんに動かせて、コーディングの爽快感を味わえる TypeScript / JavaScript 向け 2D ゲームフレームワークです。

* **公式サイト・ガイド**: https://koma-js.github.io/koma/
* **プレイグラウンド**: https://koma-js.github.io/koma/playground

## クイックスタート

```ts
import { Game, Scene, Shape2D, input } from "koma";

const game = new Game({ width: 800, height: 600, debug: true });
const scene = new Scene("Main");

const player = scene.add(Shape2D.rect(36, 36, { fillColor: "#4cc9f0" })).pos(400, 300);

player.onUpdate((dt) => {
  if (input.isDown("ArrowRight")) player.x += 240 * dt;
  if (input.isDown("ArrowLeft")) player.x -= 240 * dt;
  if (input.isDown("ArrowDown")) player.y += 240 * dt;
  if (input.isDown("ArrowUp")) player.y -= 240 * dt;
});

game.start(scene);
```

## サブパスモジュール

* `koma/tween` — アニメーション補間（`Tween`, `Easing`）
* `koma/particles` — パーティクルエフェクト（`ParticleSystem`）
* `koma/tilemap` — タイルマップ描画・簡易壁判定（`TileMap`）

## ライセンス

[MIT License](../../LICENSE)

