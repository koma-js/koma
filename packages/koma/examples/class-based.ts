import {
  Camera2D,
  Collider2D,
  Color,
  Game,
  input,
  Node2D,
  randomRange,
  Scene,
  Shape2D,
  Signal,
  Text2D,
  UILayer,
} from "../src/index.js";

/** コインノード（回転演出と円形コライダーを持つ） */
class Coin extends Node2D {
  protected override ready(): void {
    this.add(Shape2D.rect(22, 22, { fillColor: "#f9c74f", strokeColor: "#f9844a", lineWidth: 3 }));
    const collider = this.add(Collider2D.circle(14));
    collider.addTag("coin");
  }

  protected override update(dt: number): void {
    this.angle += 90 * dt;
  }
}

/** プレイヤーノード（移動・追従カメラ・スコア通知 Signal を持つ） */
class Player extends Node2D {
  readonly onCoinCollected = new Signal<(totalScore: number) => void>();
  private score = 0;
  private readonly speed = 240;

  protected override ready(): void {
    this.add(Shape2D.rect(36, 36, { fillColor: "#80ed99" }));
    this.add(new Camera2D());

    const collider = this.add(Collider2D.rect(36, 36));
    collider.onEnter.connect((other) => {
      if (!other.hasTag("coin")) return;
      this.score += 10;
      other.parent?.destroy();
      this.onCoinCollected.emit(this.score);
    }, this);
  }

  protected override update(dt: number): void {
    if (input.isDown("ArrowRight") || input.isDown("d")) this.x += this.speed * dt;
    if (input.isDown("ArrowLeft") || input.isDown("a")) this.x -= this.speed * dt;
    if (input.isDown("ArrowDown") || input.isDown("s")) this.y += this.speed * dt;
    if (input.isDown("ArrowUp") || input.isDown("w")) this.y -= this.speed * dt;
  }
}

/** メインシーン（UI とコイン生成を管理） */
class CoinGameScene extends Scene {
  protected override enter(): void {
    const ui = this.add(new UILayer());
    const scoreText = ui.add(
      new Text2D("SCORE: 0", { font: "bold 20px sans-serif", color: "#ffffff" }),
    ).pos(20, 20);
    ui.add(
      new Text2D("矢印キー / WASD で移動・Space でデバッグ表示切替（クラス継承版）", {
        font: "14px sans-serif",
        color: "#a6adc8",
      }),
    ).pos(20, 50);

    const player = this.add(new Player()).pos(400, 300);
    player.onCoinCollected.connect((totalScore) => {
      scoreText.text = `SCORE: ${totalScore}`;
      this.spawnCoin();
    }, this);

    this.spawnCoin();
  }

  private spawnCoin(): void {
    this.add(new Coin()).pos(randomRange(100, 700), randomRange(100, 500));
  }
}

// クラス継承形式の最小サンプルゲーム起動
const game = new Game({
  width: 800,
  height: 600,
  clearColor: Color.fromHex("#1a1a2e"),
  debug: true,
});

const scene = new CoinGameScene();
scene.onUpdate(() => {
  if (input.isPressed(" ")) {
    game.debug = !game.debug;
  }
});
game.start(scene);

