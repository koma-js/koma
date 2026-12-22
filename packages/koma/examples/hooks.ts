import {
  Camera2D,
  Collider2D,
  Color,
  Game,
  input,
  randomRange,
  Scene,
  Shape2D,
  Text2D,
  UILayer,
} from "../src/index.js";

// 関数フック形式の最小サンプルゲーム（矢印キー / WASD で移動してコインを集める）
const game = new Game({
  width: 800,
  height: 600,
  clearColor: Color.fromHex("#1a1a2e"),
  debug: true,
});

const scene = new Scene("HookSample");
let score = 0;

// 画面固定 UI レイヤー
const ui = scene.add(new UILayer());
const scoreText = ui.add(
  new Text2D("SCORE: 0", { font: "bold 20px sans-serif", color: "#ffffff" }),
).pos(20, 20);
ui.add(
  new Text2D("矢印キー / WASD で移動・Space でデバッグ表示切替（関数フック版）", {
    font: "14px sans-serif",
    color: "#a6adc8",
  }),
).pos(20, 50);

// プレイヤー（矩形 + 当たり判定 + 追従カメラ）
const player = scene.add(Shape2D.rect(36, 36, { fillColor: "#4cc9f0" })).pos(400, 300);
const playerCollider = player.add(Collider2D.rect(36, 36));
player.add(new Camera2D());

player.onUpdate((dt) => {
  if (input.isPressed(" ")) {
    game.debug = !game.debug;
  }
  const speed = 240;
  if (input.isDown("ArrowRight") || input.isDown("d")) player.x += speed * dt;
  if (input.isDown("ArrowLeft") || input.isDown("a")) player.x -= speed * dt;
  if (input.isDown("ArrowDown") || input.isDown("s")) player.y += speed * dt;
  if (input.isDown("ArrowUp") || input.isDown("w")) player.y -= speed * dt;
});

// コインを生成するヘルパー関数
function spawnCoin(): void {
  const coin = scene
    .add(Shape2D.circle(14, { fillColor: "#f9c74f", strokeColor: "#f9844a", lineWidth: 3 }))
    .pos(randomRange(100, 700), randomRange(100, 500));

  const coinCollider = coin.add(Collider2D.circle(14));
  coinCollider.addTag("coin");
}

// 当たり判定のイベントをフックで処理
playerCollider.onEnter.connect((other) => {
  if (!other.hasTag("coin")) return;
  score += 10;
  scoreText.text = `SCORE: ${score}`;
  other.parent?.destroy();
  spawnCoin();
}, playerCollider);

spawnCoin();
game.start(scene);

