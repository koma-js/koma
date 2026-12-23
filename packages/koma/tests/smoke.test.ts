import { describe, expect, it } from "vitest";
import { KOMA_VERSION } from "../src/index.js";

describe("環境構築スモークテスト", () => {
  it("エントリポイントからバージョン定数を参照できること", () => {
    expect(KOMA_VERSION).toBe("0.4.0");
  });
});

