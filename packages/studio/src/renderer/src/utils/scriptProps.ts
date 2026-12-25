export type ScriptPropType = "number" | "string" | "boolean";

export interface ScriptPropDef {
  name: string;
  type: ScriptPropType;
  defaultValue: number | string | boolean;
}

const BUILT_IN_NODE_PROP_KEYS = new Set([
  "name",
  "type",
  "x",
  "y",
  "angle",
  "scaleX",
  "scaleY",
  "zIndex",
  "visible",
  "source",
  "anchorX",
  "anchorY",
  "alpha",
  "shape",
  "fillColor",
  "text",
  "font",
  "color",
  "align",
  "baseline",
  "zoom",
  "active",
  "layer",
  "mask",
  "enabled",
]);

function stripCommentsPreserveLines(source: string): string {
  // 文字列リテラル内の // や /* を壊さないように走査してコメントのみ空白化する
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      out += ch;
      i++;
      while (i < source.length) {
        const c = source[i];
        out += c;
        if (c === "\\" && i + 1 < source.length) {
          out += source[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === quote) break;
      }
      continue;
    }

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n") {
        i++;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

function findTargetClassBodyRange(cleaned: string): { start: number; end: number } | null {
  const defaultClassMatch = /\bexport\s+default\s+class\b/.exec(cleaned);
  const fallbackClassMatch = /\bclass\s+[A-Za-z_][A-Za-z0-9_]*\b/.exec(cleaned);
  const match = defaultClassMatch ?? fallbackClassMatch;
  if (!match) return null;

  let i = match.index + match[0].length;
  let braceStart = -1;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      i++;
      while (i < cleaned.length) {
        if (cleaned[i] === "\\") {
          i += 2;
          continue;
        }
        if (cleaned[i++] === quote) break;
      }
      continue;
    }
    if (ch === "{") {
      braceStart = i;
      break;
    }
    i++;
  }
  if (braceStart === -1) return null;

  let depth = 0;
  for (let j = braceStart; j < cleaned.length; j++) {
    const ch = cleaned[j];
    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      j++;
      while (j < cleaned.length) {
        if (cleaned[j] === "\\") {
          j += 2;
          continue;
        }
        if (cleaned[j] === quote) break;
        j++;
      }
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return { start: braceStart + 1, end: j };
      }
    }
  }
  return null;
}

function parsePrimitiveLiteral(
  raw: string,
): { type: ScriptPropType; value: number | string | boolean } | null {
  const trimmed = raw.trim();
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      return { type: "number", value: num };
    }
  }
  if (trimmed === "true") return { type: "boolean", value: true };
  if (trimmed === "false") return { type: "boolean", value: false };

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith("`") && trimmed.endsWith("`") && !trimmed.includes("${"))
  ) {
    const inner = trimmed.slice(1, -1);
    return { type: "string", value: inner };
  }
  return null;
}

/**
 * TypeScript スクリプトのデフォルトエクスポートクラスから、
 * インスペクタ編集可能な公開プリミティブプロパティ（number / string / boolean）を抽出する。
 */
export function extractScriptProperties(source: string): ScriptPropDef[] {
  const cleaned = stripCommentsPreserveLines(source);
  const range = findTargetClassBodyRange(cleaned);
  if (!range) return [];

  const body = cleaned.slice(range.start, range.end);
  const results: ScriptPropDef[] = [];
  const seen = new Set<string>();

  let depth = 0;
  let lineStart = 0;

  const processLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (/^(?:private|protected|static|readonly|get|set|async)\b/.test(trimmed)) return;

    const fieldMatch =
      /^(?:public\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*(?:number|string|boolean))?\s*=\s*(.+?)\s*;?\s*$/.exec(
        trimmed,
      );
    if (!fieldMatch) return;

    const name = fieldMatch[1];
    const rhs = fieldMatch[2];
    if (!name || !rhs || BUILT_IN_NODE_PROP_KEYS.has(name) || seen.has(name)) return;

    const parsed = parsePrimitiveLiteral(rhs);
    if (!parsed) return;

    seen.add(name);
    results.push({
      name,
      type: parsed.type,
      defaultValue: parsed.value,
    });
  };

  for (let i = 0; i <= body.length; i++) {
    const ch = i < body.length ? body[i] : "\n";
    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      i++;
      while (i < body.length) {
        if (body[i] === "\\") {
          i += 2;
          continue;
        }
        if (body[i] === quote) break;
        i++;
      }
      continue;
    }

    if (ch === "\n") {
      if (depth === 0) {
        processLine(body.slice(lineStart, i));
      }
      lineStart = i + 1;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth = Math.max(0, depth - 1);
    }
  }

  return results;
}
