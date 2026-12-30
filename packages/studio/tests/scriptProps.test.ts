import { describe, expect, it } from "vitest";
import { extractScriptProperties } from "../src/renderer/src/utils/scriptProps.js";

describe("scriptProps", () => {
  it("extracts public primitive fields with default values", () => {
    const code = `
import { Node2D } from "koma-js";

export default class Player extends Node2D {
  speed = 200;
  public gravity: number = -9.8;
  label: string = "Hero";
  isActive = true;
  private secret = 999;
  protected internalFlag = false;
  static version = 1;
  readonly id = "abc";
  velocity = { x: 0, y: 0 };

  protected override update(dt: number): void {
    const localVar = 123;
    this.x += this.speed * dt;
  }
}
`;
    expect(extractScriptProperties(code)).toEqual([
      { name: "speed", type: "number", defaultValue: 200 },
      { name: "gravity", type: "number", defaultValue: -9.8 },
      { name: "label", type: "string", defaultValue: "Hero" },
      { name: "isActive", type: "boolean", defaultValue: true },
    ]);
  });

  it("ignores comments and built-in Node2D properties", () => {
    const code = `
export default class Enemy extends Node2D {
  x = 100;
  // commentedOut = 50;
  /* blockComment = "nope"; */
  hp = 3;
  tagName = 'boss';
}
`;
    expect(extractScriptProperties(code)).toEqual([
      { name: "hp", type: "number", defaultValue: 3 },
      { name: "tagName", type: "string", defaultValue: "boss" },
    ]);
  });

  it("returns empty array when no class is found", () => {
    expect(extractScriptProperties("const x = 1;")).toEqual([]);
  });
});
