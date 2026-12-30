---
sidebar_position: 4
---

# 入力・音声・アセット管理

`koma.js` では、キーボード／マウス入力・音声再生・アセット読み込みを統一ファサード（`input`, `audio`, `assets`）から呼び出せます。

---

## 1. 入力（`input`）

`input` はフレーム単位で押下状態を管理します。

* `input.isDown(key)` — 押されている間ずっと `true`（移動など）
* `input.isPressed(key)` — 押した **最初の 1 フレームだけ** `true`（ジャンプ、決定ボタンなど）
* `input.isReleased(key)` — 離した瞬間だけ `true`

マウス操作も同様に `input.mouseX` / `input.mouseY` や `input.isMouseDown(0)` / `input.isMousePressed(0)` で取得できます。

```ts
player.onUpdate((dt) => {
  if (input.isDown("ArrowRight") || input.isDown("d")) {
    player.x += 240 * dt;
  }
  if (input.isPressed("Space")) {
    jump();
  }
});
```

---

## 2. アセット管理（`assets`）

### プリロード（推奨）
ゲーム開始前に `await assets.load(...)` で画像や音声をまとめて読み込んでおくと、プレイ中の読み込み待ちを防げます。

```ts
import { Game, Scene, Sprite, assets } from "koma-js";

await assets.load({
  player: "assets/player.png",
  jumpSe: "assets/jump.wav",
  bgm: "assets/stage1.mp3",
});

const sprite = scene.add(new Sprite("player"));
```

### 自動ロード
`new Sprite("assets/enemy.png")` のようにパスを直接渡した場合、未ロードであれば裏側で自動的に非同期ロードを開始し、準備でき次第描画されます。

---

## 3. 音声再生（`audio`）

効果音（SE）と BGM を分けて管理します。ブラウザの自動再生制限（Autoplay Policy）に対しては、最初のユーザー操作を検知して自動で `AudioContext` をアンロックします。

```ts
import { audio } from "koma-js";

// 効果音（重ね再生・playbackRate で音程/速度変更が可能）
audio.play("jumpSe", { volume: 0.8, playbackRate: 1.15 });

// BGM（既定でループ再生、別の BGM を呼ぶと自動で切り替わる）
audio.playBgm("bgm", { volume: 0.5 });

// マスター音量変更・BGM 一時停止/再開/停止
audio.setMasterVolume(0.7);
audio.pauseBgm();
audio.resumeBgm();
audio.stopBgm();
```

