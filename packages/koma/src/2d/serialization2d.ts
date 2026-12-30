import { warnOnce } from "../core/errors.js";
import type { NodeRegistry } from "../core/serialization.js";
import { Color } from "../math/Color.js";
import { AnimatedSprite, type SpriteAnimation } from "./AnimatedSprite.js";
import { Camera2D } from "./Camera2D.js";
import { Collider2D, type ColliderShape } from "./Collider2D.js";
import { Node2D } from "./Node2D.js";
import { Shape2D, type Shape2DKind } from "./Shape2D.js";
import { Sprite } from "./Sprite.js";
import { Text2D } from "./Text2D.js";
import { UILayer } from "./UILayer.js";

function serializeColor(color: Color | string | undefined): string | undefined {
  if (color === undefined) return undefined;
  return color instanceof Color ? color.toHex() : color;
}

function serializeNode2DProps(node: Node2D): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  if (node.x !== 0) props.x = node.x;
  if (node.y !== 0) props.y = node.y;
  if (node.angle !== 0) props.angle = node.angle;
  if (node.scaleX !== 1) props.scaleX = node.scaleX;
  if (node.scaleY !== 1) props.scaleY = node.scaleY;
  if (node.zIndex !== 0) props.zIndex = node.zIndex;
  if (!node.visible) props.visible = false;
  return props;
}

function applyNode2DProps<T extends Node2D>(node: T, props: Record<string, unknown>): T {
  if (typeof props.x === "number") node.x = props.x;
  if (typeof props.y === "number") node.y = props.y;
  if (typeof props.angle === "number") node.angle = props.angle;
  if (typeof props.scaleX === "number") node.scaleX = props.scaleX;
  if (typeof props.scaleY === "number") node.scaleY = props.scaleY;
  if (typeof props.zIndex === "number") node.zIndex = props.zIndex;
  if (typeof props.visible === "boolean") node.visible = props.visible;
  return node;
}

/** 2D モジュール標準ノードのコーデックを `NodeRegistry` に登録する */
export function register2DCodecs(registry: NodeRegistry): NodeRegistry {
  registry.register<Node2D>({
    type: "Node2D",
    serialize: (node) => serializeNode2DProps(node),
    deserialize: (props) => applyNode2DProps(new Node2D(), props),
  });

  registry.register<Sprite>({
    type: "Sprite",
    serialize: (node) => {
      const props = serializeNode2DProps(node);
      if (typeof node.source === "string") {
        props.source = node.source;
      } else {
        warnOnce(
          `serialization:sprite-nonstring:${node.name}`,
          `Sprite "${node.name || "Sprite"}" の source が文字列パスではないためシリアライズから省略されました。`,
        );
      }
      if (node.width !== undefined) props.width = node.width;
      if (node.height !== undefined) props.height = node.height;
      if (node.anchorX !== 0.5) props.anchorX = node.anchorX;
      if (node.anchorY !== 0.5) props.anchorY = node.anchorY;
      if (node.alpha !== 1) props.alpha = node.alpha;
      if (node.flipX) props.flipX = true;
      if (node.flipY) props.flipY = true;
      return props;
    },
    deserialize: (props) => {
      const sprite = new Sprite(typeof props.source === "string" ? props.source : "", {
        width: typeof props.width === "number" ? props.width : undefined,
        height: typeof props.height === "number" ? props.height : undefined,
        anchorX: typeof props.anchorX === "number" ? props.anchorX : undefined,
        anchorY: typeof props.anchorY === "number" ? props.anchorY : undefined,
        alpha: typeof props.alpha === "number" ? props.alpha : undefined,
        flipX: typeof props.flipX === "boolean" ? props.flipX : undefined,
        flipY: typeof props.flipY === "boolean" ? props.flipY : undefined,
      });
      return applyNode2DProps(sprite, props);
    },
  });

  registry.register<AnimatedSprite>({
    type: "AnimatedSprite",
    serialize: (node) => {
      const props = serializeNode2DProps(node);
      if (typeof node.source === "string") {
        props.source = node.source;
      }
      props.frameWidth = node.frameWidth;
      props.frameHeight = node.frameHeight;
      if (node.columns !== undefined) props.columns = node.columns;
      if (node.width !== undefined) props.width = node.width;
      if (node.height !== undefined) props.height = node.height;
      if (node.anchorX !== 0.5) props.anchorX = node.anchorX;
      if (node.anchorY !== 0.5) props.anchorY = node.anchorY;
      if (node.alpha !== 1) props.alpha = node.alpha;
      if (node.flipX) props.flipX = true;
      if (node.flipY) props.flipY = true;
      if (Object.keys(node.animations).length > 0) {
        props.animations = structuredClone(node.animations);
      }
      if (node.currentAnimation) {
        props.initialAnimation = node.currentAnimation;
      }
      return props;
    },
    deserialize: (props) => {
      const sprite = new AnimatedSprite(typeof props.source === "string" ? props.source : "", {
        frameWidth: typeof props.frameWidth === "number" ? props.frameWidth : 32,
        frameHeight: typeof props.frameHeight === "number" ? props.frameHeight : 32,
        columns: typeof props.columns === "number" ? props.columns : undefined,
        width: typeof props.width === "number" ? props.width : undefined,
        height: typeof props.height === "number" ? props.height : undefined,
        anchorX: typeof props.anchorX === "number" ? props.anchorX : undefined,
        anchorY: typeof props.anchorY === "number" ? props.anchorY : undefined,
        alpha: typeof props.alpha === "number" ? props.alpha : undefined,
        flipX: typeof props.flipX === "boolean" ? props.flipX : undefined,
        flipY: typeof props.flipY === "boolean" ? props.flipY : undefined,
        animations:
          props.animations && typeof props.animations === "object"
            ? (props.animations as Record<string, SpriteAnimation>)
            : undefined,
        initialAnimation:
          typeof props.initialAnimation === "string" ? props.initialAnimation : undefined,
      });
      return applyNode2DProps(sprite, props);
    },
  });

  registry.register<Shape2D>({
    type: "Shape2D",
    serialize: (node) => {
      const props = serializeNode2DProps(node);
      props.shape = node.shape;
      const fill = serializeColor(node.fillColor);
      if (fill !== undefined) props.fillColor = fill;
      const stroke = serializeColor(node.strokeColor);
      if (stroke !== undefined) props.strokeColor = stroke;
      if (node.lineWidth !== 1) props.lineWidth = node.lineWidth;
      if (node.alpha !== 1) props.alpha = node.alpha;
      return props;
    },
    deserialize: (props) => {
      const rawShape = props.shape as Shape2DKind | undefined;
      const shape: Shape2DKind =
        rawShape && typeof rawShape === "object"
          ? rawShape
          : { kind: "rect", width: 32, height: 32, anchorX: 0.5, anchorY: 0.5 };
      const node = new Shape2D(shape, {
        fillColor: typeof props.fillColor === "string" ? props.fillColor : undefined,
        strokeColor: typeof props.strokeColor === "string" ? props.strokeColor : undefined,
        lineWidth: typeof props.lineWidth === "number" ? props.lineWidth : undefined,
        alpha: typeof props.alpha === "number" ? props.alpha : undefined,
      });
      return applyNode2DProps(node, props);
    },
  });

  registry.register<Text2D>({
    type: "Text2D",
    serialize: (node) => {
      const props = serializeNode2DProps(node);
      props.text = node.text;
      if (node.font !== "16px sans-serif") props.font = node.font;
      props.color = serializeColor(node.color);
      if (node.align !== "left") props.align = node.align;
      if (node.baseline !== "top") props.baseline = node.baseline;
      if (node.alpha !== 1) props.alpha = node.alpha;
      return props;
    },
    deserialize: (props) => {
      const node = new Text2D(typeof props.text === "string" ? props.text : "", {
        font: typeof props.font === "string" ? props.font : undefined,
        color: typeof props.color === "string" ? props.color : undefined,
        align: props.align as "left" | "center" | "right" | undefined,
        baseline: props.baseline as "top" | "middle" | "bottom" | undefined,
        alpha: typeof props.alpha === "number" ? props.alpha : undefined,
      });
      return applyNode2DProps(node, props);
    },
  });

  registry.register<Camera2D>({
    type: "Camera2D",
    serialize: (node) => {
      const props = serializeNode2DProps(node);
      if (node.zoom !== 1) props.zoom = node.zoom;
      if (!node.active) props.active = false;
      return props;
    },
    deserialize: (props) => {
      const cam = new Camera2D(typeof props.zoom === "number" ? props.zoom : 1);
      if (typeof props.active === "boolean") cam.active = props.active;
      return applyNode2DProps(cam, props);
    },
  });

  registry.register<UILayer>({
    type: "UILayer",
    serialize: (node) => (node.visible ? undefined : { visible: false }),
    deserialize: (props) => {
      const layer = new UILayer();
      if (typeof props.visible === "boolean") layer.visible = props.visible;
      return layer;
    },
  });

  registry.register<Collider2D>({
    type: "Collider2D",
    serialize: (node) => {
      const props = serializeNode2DProps(node);
      props.shape = node.shape;
      if (node.layer !== 1) props.layer = node.layer;
      if (node.mask !== 0xffffffff) props.mask = node.mask;
      if (!node.enabled) props.enabled = false;
      return props;
    },
    deserialize: (props) => {
      const rawShape = props.shape as ColliderShape | undefined;
      const shape: ColliderShape =
        rawShape && typeof rawShape === "object"
          ? rawShape
          : { kind: "rect", width: 32, height: 32 };
      const collider = new Collider2D(shape, {
        layer: typeof props.layer === "number" ? props.layer : undefined,
        mask: typeof props.mask === "number" ? props.mask : undefined,
        enabled: typeof props.enabled === "boolean" ? props.enabled : undefined,
      });
      return applyNode2DProps(collider, props);
    },
  });

  return registry;
}
