import { KomaError } from "./errors.js";
import { Node } from "./Node.js";
import { Scene } from "./Scene.js";
import { Timer } from "./Timer.js";

/** シーンデータ形式の現行バージョン */
export const SCENE_FORMAT_VERSION = 1 as const;

/** JSON 互換のシリアライズ済みノード表現 */
export interface NodeData {
  type: string;
  name?: string;
  tags?: string[];
  props?: Record<string, unknown>;
  /** 将来の Studio / ランタイム連携用スクリプトパス（例: "scripts/Player.ts"） */
  script?: string;
  children?: NodeData[];
}

/** JSON 互換のシリアライズ済みシーン表現 */
export interface SceneData {
  formatVersion: number;
  root: NodeData;
}

/** 個別ノード型のシリアライズ／デシリアライズ定義 */
export interface NodeCodec<T extends Node = Node> {
  readonly type: string;
  serialize(node: T): Record<string, unknown> | undefined;
  deserialize(props: Record<string, unknown>, data: NodeData): T;
}

/** デシリアライズ時のオプション */
export interface DeserializeOptions {
  registry?: NodeRegistry;
  /** スクリプトパスを持つノード復元時に呼ばれる拡張フック */
  resolveScript?: (scriptPath: string, data: NodeData, node: Node) => Node | void;
}

/**
 * `type` 文字列と `NodeCodec` を紐づける登録表
 */
export class NodeRegistry {
  private readonly codecs = new Map<string, NodeCodec<Node>>();

  /** ノードコーデックを登録する（同じ type があれば上書き） */
  register<T extends Node>(codec: NodeCodec<T>): this {
    this.codecs.set(codec.type, codec as unknown as NodeCodec<Node>);
    return this;
  }

  /** 指定した type が登録されているか判定する */
  has(type: string): boolean {
    return this.codecs.has(type);
  }

  /** 指定した type のコーデックを取得する */
  get(type: string): NodeCodec<Node> | undefined {
    return this.codecs.get(type);
  }

  /** 指定した type の登録を解除する */
  unregister(type: string): boolean {
    return this.codecs.delete(type);
  }

  /** 登録されている全 type 名を返す */
  listTypes(): string[] {
    return Array.from(this.codecs.keys());
  }

  /** 登録内容を複製した新しいレジストリを返す */
  clone(): NodeRegistry {
    const copy = new NodeRegistry();
    for (const codec of this.codecs.values()) {
      copy.codecs.set(codec.type, codec);
    }
    return copy;
  }
}

/** コアノード（`Node`, `Scene`）の標準コーデックをレジストリに登録する */
export function registerCoreCodecs(registry: NodeRegistry): NodeRegistry {
  registry.register<Node>({
    type: "Node",
    serialize: () => undefined,
    deserialize: (_props, data) => new Node(data.name ?? ""),
  });

  registry.register<Scene>({
    type: "Scene",
    serialize: () => undefined,
    deserialize: (_props, data) => new Scene(data.name ?? "Scene"),
  });

  registry.register<Timer>({
    type: "Timer",
    serialize: (node) => ({
      duration: node.duration,
      repeat: node.repeat,
      autostart: node.autostart,
    }),
    deserialize: (props, data) => {
      const timer = new Timer({
        duration: typeof props["duration"] === "number" ? props["duration"] : 1,
        repeat: typeof props["repeat"] === "boolean" ? props["repeat"] : false,
        autostart: typeof props["autostart"] === "boolean" ? props["autostart"] : true,
      });
      if (data.name) timer.name = data.name;
      return timer;
    },
  });

  return registry;
}

function getFallbackRegistry(): NodeRegistry {
  return registerCoreCodecs(new NodeRegistry());
}

/**
 * ノードおよびシーンツリーを `NodeData` / `SceneData` へ相互変換するローダー
 */
export const SceneLoader = {
  /** 単一ノード（およびその子孫）を `NodeData` へシリアライズする */
  serializeNode(node: Node, registry: NodeRegistry = getFallbackRegistry()): NodeData {
    const codec = registry.get(node.type);
    if (!codec) {
      throw new KomaError(
        "SERIALIZATION_ERROR",
        `未登録のノード型 "${node.type}" はシリアライズできません。NodeRegistry に登録してください。`,
      );
    }

    const data: NodeData = { type: node.type };
    if (node.name) {
      data.name = node.name;
    }

    const tags = node.getTags();
    if (tags.length > 0) {
      data.tags = tags;
    }

    const props = codec.serialize(node);
    if (props && Object.keys(props).length > 0) {
      data.props = props;
    }

    if (node.children.length > 0) {
      data.children = node.children.map((child) => SceneLoader.serializeNode(child, registry));
    }

    return data;
  },

  /** `NodeData` からノード（およびその子孫）を復元する */
  deserializeNode(data: NodeData, options: DeserializeOptions = {}): Node {
    if (!data || typeof data !== "object" || typeof data.type !== "string" || !data.type) {
      throw new KomaError(
        "SERIALIZATION_ERROR",
        "ノードデータの形式が不正です。有効な `type` プロパティが必要です。",
      );
    }

    const registry = options.registry ?? getFallbackRegistry();
    const codec = registry.get(data.type);
    if (!codec) {
      throw new KomaError(
        "SERIALIZATION_ERROR",
        `未登録のノード型 "${data.type}" は復元できません。NodeRegistry に登録してください。`,
      );
    }

    const props = data.props && typeof data.props === "object" ? data.props : {};
    let node = codec.deserialize(props, data);

    if (data.name !== undefined) {
      node.name = data.name;
    }
    if (Array.isArray(data.tags)) {
      for (const tag of data.tags) {
        if (typeof tag === "string") {
          node.addTag(tag);
        }
      }
    }

    if (data.script && options.resolveScript) {
      const replaced = options.resolveScript(data.script, data, node);
      if (replaced instanceof Node) {
        node = replaced;
      }
    }

    if (Array.isArray(data.children)) {
      for (const childData of data.children) {
        node.add(SceneLoader.deserializeNode(childData, options));
      }
    }

    return node;
  },

  /** `Scene` ツリー全体を `SceneData` へシリアライズする */
  serializeScene(scene: Scene, registry: NodeRegistry = getFallbackRegistry()): SceneData {
    return {
      formatVersion: SCENE_FORMAT_VERSION,
      root: SceneLoader.serializeNode(scene, registry),
    };
  },

  /** `SceneData` から `Scene` ツリー全体を復元する */
  deserializeScene(data: SceneData, options: DeserializeOptions = {}): Scene {
    if (!data || typeof data !== "object") {
      throw new KomaError("SERIALIZATION_ERROR", "シーンデータの形式が不正です。");
    }
    if (data.formatVersion !== SCENE_FORMAT_VERSION) {
      throw new KomaError(
        "SERIALIZATION_ERROR",
        `サポートされていない formatVersion です: ${String(data.formatVersion)}（期待値: ${SCENE_FORMAT_VERSION}）`,
      );
    }

    const root = SceneLoader.deserializeNode(data.root, options);
    if (!(root instanceof Scene)) {
      throw new KomaError(
        "SERIALIZATION_ERROR",
        `シーンデータの root は Scene である必要があります（実際: "${root.type}"）。`,
      );
    }
    return root;
  },

  /** `Scene` を JSON 文字列へシリアライズする */
  stringifyScene(scene: Scene, registry?: NodeRegistry, space: number = 2): string {
    return JSON.stringify(SceneLoader.serializeScene(scene, registry), null, space);
  },

  /** JSON 文字列から `Scene` を復元する */
  parseScene(json: string, options: DeserializeOptions = {}): Scene {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch (err) {
      throw new KomaError(
        "SERIALIZATION_ERROR",
        `シーン JSON のパースに失敗しました: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err },
      );
    }
    return SceneLoader.deserializeScene(parsed as SceneData, options);
  },
};
