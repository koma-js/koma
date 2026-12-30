import BrowserOnly from "@docusaurus/BrowserOnly";
import Layout from "@theme/Layout";
import {
  Collider2D,
  Color,
  Game,
  input,
  randomRange,
  Scene,
  Shape2D,
  Text2D,
  UILayer,
} from "koma-js";
import { ParticleSystem } from "koma-js/particles";
import { TileMap } from "koma-js/tilemap";
import { Easing, Tween } from "koma-js/tween";
import { type ReactNode, useCallback, useState } from "react";
import { KomaCanvasDemo } from "../components/KomaCanvasDemo";

type DemoId = "coin" | "tween" | "particles" | "tilemap";

interface DemoTab {
  id: DemoId;
  label: string;
  description: string;
  hint: string;
}

const DEMO_TABS: DemoTab[] = [
  {
    id: "coin",
    label: "1. コイン集め（koma）",
    description: "Shape2D・Collider2D・UILayer・Text2D・input を組み合わせた基本ミニゲームです。",
    hint: "操作: WASD または 矢印キーで移動（デバッグ表示 ON で判定枠と FPS を確認できます）",
  },
  {
    id: "tween",
    label: "2. イージング比較（koma/tween）",
    description: "Easing（linear / outQuad / outBack / outBounce）の補間カーブの違いを同時に比較できます。",
    hint: "操作: 「リセット」を押すと左から右へ 4 つのボックスが同時にアニメーションします",
  },
  {
    id: "particles",
    label: "3. クリック花火（koma/particles）",
    description: "ParticleSystem の配列プールを使った burst() パーティクル演出です。",
    hint: "操作: キャンバス内の好きな場所をクリックすると花火が弾けます",
  },
  {
    id: "tilemap",
    label: "4. 迷路ウォーク（koma/tilemap）",
    description: "TileMap の colorMap 描画と isSolidAt() を使った壁判定デモです。",
    hint: "操作: WASD または 矢印キーで青い壁を避けて迷路内を移動できます",
  },
];

const WIDTH = 720;
const HEIGHT = 400;

function createCoinGame(canvas: HTMLCanvasElement, debug: boolean): Game {
  const game = new Game({
    width: WIDTH,
    height: HEIGHT,
    canvas,
    clearColor: Color.fromHex("#1a1a2e"),
    debug,
  });

  const scene = new Scene("CoinDemo");
  let score = 0;

  const ui = scene.add(new UILayer());
  const scoreText = ui
    .add(new Text2D("SCORE: 0", { font: "bold 18px sans-serif", color: "#ffffff" }))
    .pos(16, 16);

  const player = scene.add(Shape2D.rect(32, 32, { fillColor: "#4cc9f0" })).pos(WIDTH / 2, HEIGHT / 2);
  const playerCol = player.add(Collider2D.rect(32, 32));

  player.onUpdate((dt) => {
    const speed = 220;
    if (input.isDown("ArrowRight") || input.isDown("d")) player.x += speed * dt;
    if (input.isDown("ArrowLeft") || input.isDown("a")) player.x -= speed * dt;
    if (input.isDown("ArrowDown") || input.isDown("s")) player.y += speed * dt;
    if (input.isDown("ArrowUp") || input.isDown("w")) player.y -= speed * dt;
    player.x = Math.max(20, Math.min(WIDTH - 20, player.x));
    player.y = Math.max(20, Math.min(HEIGHT - 20, player.y));
  });

  const spawnCoin = (): void => {
    const coin = scene
      .add(Shape2D.circle(12, { fillColor: "#f9c74f", strokeColor: "#f9844a", lineWidth: 3 }))
      .pos(randomRange(60, WIDTH - 60), randomRange(60, HEIGHT - 60));
    coin.add(Collider2D.circle(12)).addTag("coin");
  };

  playerCol.onEnter.connect((other) => {
    if (!other.hasTag("coin")) return;
    score += 10;
    scoreText.text = `SCORE: ${score}`;
    other.parent?.destroy();
    spawnCoin();
  }, playerCol);

  spawnCoin();
  return game.start(scene);
}

function createTweenDemo(canvas: HTMLCanvasElement, debug: boolean): Game {
  const game = new Game({
    width: WIDTH,
    height: HEIGHT,
    canvas,
    clearColor: Color.fromHex("#181825"),
    debug,
  });

  const scene = new Scene("TweenDemo");
  const rows = [
    { label: "linear", ease: Easing.linear, color: "#89b4fa" },
    { label: "outQuad", ease: Easing.outQuad, color: "#a6e3a1" },
    { label: "outBack", ease: Easing.outBack, color: "#f9e2af" },
    { label: "outBounce", ease: Easing.outBounce, color: "#f38ba8" },
  ];

  rows.forEach((row, idx) => {
    const y = 75 + idx * 80;
    scene.add(new Text2D(row.label, { font: "14px sans-serif", color: "#cdd6f4" })).pos(24, y - 8);
    const box = scene.add(Shape2D.rect(32, 32, { fillColor: row.color })).pos(140, y);
    const tween = box.add(new Tween());
    tween
      .to(box, { x: 620 }, 1.4, { ease: row.ease, yoyo: true })
      .wait(0.3)
      .repeat(-1);
  });

  return game.start(scene);
}

function createParticlesDemo(canvas: HTMLCanvasElement, debug: boolean): Game {
  const game = new Game({
    width: WIDTH,
    height: HEIGHT,
    canvas,
    clearColor: Color.fromHex("#11111b"),
    debug,
  });

  const scene = new Scene("ParticlesDemo");
  scene
    .add(
      new Text2D("キャンバス内をクリックして花火を打ち上げよう", {
        font: "15px sans-serif",
        color: "#bac2de",
      }),
    )
    .pos(20, 20);

  const palette = ["#f38ba8", "#fab387", "#f9e2af", "#a6e3a1", "#89dceb", "#cba6f7"];
  let colorIndex = 0;

  scene.onUpdate(() => {
    if (input.isMousePressed(0)) {
      const startColor = palette[colorIndex % palette.length]!;
      colorIndex++;

      const firework = scene.add(
        new ParticleSystem({
          maxParticles: 40,
          shape: "circle",
          lifetime: [0.4, 0.9],
          speed: [60, 220],
          spread: 360,
          gravityY: 180,
          startSize: 6,
          endSize: 0,
          startColor,
        }),
      );
      firework.pos(input.mouseX, input.mouseY);
      firework.burst(32);
      firework.onFinished.connect(() => firework.destroy(), firework);
    }
  });

  return game.start(scene);
}

function createTileMapDemo(canvas: HTMLCanvasElement, debug: boolean): Game {
  const game = new Game({
    width: WIDTH,
    height: HEIGHT,
    canvas,
    clearColor: Color.fromHex("#1e1e2e"),
    debug,
  });

  const scene = new Scene("TileMapDemo");
  const tileSize = 40;
  const map = scene
    .add(
      new TileMap({
        tileWidth: tileSize,
        tileHeight: tileSize,
        colorMap: { 1: "#45475a", 2: "#313244" },
        solidTiles: [1],
      }),
    )
    .pos(40, 20);

  map.setData([
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 1],
    [1, 2, 1, 2, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 2, 1],
    [1, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 1, 2, 1],
    [1, 2, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 2, 1],
    [1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 1, 2, 2, 2, 1],
    [1, 1, 1, 2, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 2, 1],
    [1, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  ]);

  const player = scene.add(Shape2D.circle(12, { fillColor: "#80ed99" })).pos(100, 80);
  const radius = 12;

  const canMoveTo = (nx: number, ny: number): boolean => {
    return (
      !map.isSolidAt(nx - radius, ny - radius) &&
      !map.isSolidAt(nx + radius, ny - radius) &&
      !map.isSolidAt(nx - radius, ny + radius) &&
      !map.isSolidAt(nx + radius, ny + radius)
    );
  };

  player.onUpdate((dt) => {
    const speed = 180;
    let dx = 0;
    let dy = 0;
    if (input.isDown("ArrowRight") || input.isDown("d")) dx += speed * dt;
    if (input.isDown("ArrowLeft") || input.isDown("a")) dx -= speed * dt;
    if (input.isDown("ArrowDown") || input.isDown("s")) dy += speed * dt;
    if (input.isDown("ArrowUp") || input.isDown("w")) dy -= speed * dt;

    if (dx !== 0 && canMoveTo(player.x + dx, player.y)) player.x += dx;
    if (dy !== 0 && canMoveTo(player.x, player.y + dy)) player.y += dy;
  });

  return game.start(scene);
}

export default function PlaygroundPage(): ReactNode {
  const [activeId, setActiveId] = useState<DemoId>("coin");
  const currentTab = DEMO_TABS.find((t) => t.id === activeId) ?? DEMO_TABS[0]!;

  const setup = useCallback(
    (canvas: HTMLCanvasElement, debug: boolean): Game => {
      switch (activeId) {
        case "tween":
          return createTweenDemo(canvas, debug);
        case "particles":
          return createParticlesDemo(canvas, debug);
        case "tilemap":
          return createTileMapDemo(canvas, debug);
        case "coin":
        default:
          return createCoinGame(canvas, debug);
      }
    },
    [activeId],
  );

  return (
    <Layout
      title="プレイグラウンド"
      description="koma.js の機能をブラウザ上でそのまま動かして試せるライブデモ"
    >
      <main className="container" style={{ padding: "2.5rem 1rem 4rem" }}>
        <h1>インタラクティブ・プレイグラウンド</h1>
        <p style={{ color: "var(--ifm-color-emphasis-700)", marginBottom: "1.5rem" }}>
          <code>koma</code> 本体および拡張モジュール（<code>koma/tween</code>・
          <code>koma/particles</code>・<code>koma/tilemap</code>）をブラウザ上でそのまま動かせます。
        </p>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1.5rem" }}>
          {DEMO_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`button button--sm ${
                activeId === tab.id ? "button--primary" : "button--outline button--secondary"
              }`}
              onClick={() => setActiveId(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          style={{
            padding: "1.25rem",
            borderRadius: "12px",
            border: "1px solid var(--ifm-color-emphasis-200)",
            background: "var(--ifm-background-surface-color)",
          }}
        >
          <p style={{ marginBottom: "0.35rem", fontWeight: 600 }}>{currentTab.description}</p>
          <p
            style={{
              marginBottom: "1rem",
              fontSize: "0.9rem",
              color: "var(--ifm-color-emphasis-700)",
            }}
          >
            {currentTab.hint}
          </p>

          <BrowserOnly fallback={<p>デモを読み込み中...</p>}>
            {() => <KomaCanvasDemo width={WIDTH} height={HEIGHT} setup={setup} />}
          </BrowserOnly>
        </div>
      </main>
    </Layout>
  );
}

