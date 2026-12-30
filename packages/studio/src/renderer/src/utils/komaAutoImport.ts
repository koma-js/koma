import type { KomaTypeLib } from "../../../shared/ipc.js";

export type KomaSymbolKind = "class" | "function" | "const" | "type";

export interface KomaExportSymbol {
  name: string;
  module: string;
  kind: KomaSymbolKind;
}

export interface TextEditDescriptor {
  range: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  };
  text: string;
}

function resolveDtsPath(fromFile: string, specifier: string): string {
  const baseDir = fromFile.slice(0, fromFile.lastIndexOf("/") + 1);
  const parts = (baseDir + specifier).split("/");
  const normalized: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (normalized.length > 0 && normalized[normalized.length - 1] !== "file:") {
        normalized.pop();
      }
      continue;
    }
    normalized.push(part);
  }
  // `file:///...` のスラッシュ構造を復元
  const joined = normalized[0] === "file:" ? `file:///${normalized.slice(1).join("/")}` : normalized.join("/");
  return joined.replace(/\.js$/, ".d.ts");
}

function detectDeclKind(content: string | undefined, name: string): KomaSymbolKind {
  if (!content) return "const";
  const esc = escapeRegExp(name);
  if (new RegExp(`\\b(?:export\\s+)?(?:declare\\s+)?(?:abstract\\s+)?class\\s+${esc}\\b`).test(content)) {
    return "class";
  }
  if (new RegExp(`\\b(?:export\\s+)?(?:declare\\s+)?function\\s+${esc}\\b`).test(content)) {
    return "function";
  }
  if (new RegExp(`\\b(?:export\\s+)?(?:declare\\s+)?(?:interface|type)\\s+${esc}\\b`).test(content)) {
    return "type";
  }
  return "const";
}

/**
 * `collectKomaTypeDefinitions()` が返した `.d.ts` と `package.json` から
 * 公開シンボル一覧を自動抽出する（手書きメンテナンス不要）
 */
export function extractKomaExportSymbols(libs: readonly KomaTypeLib[]): KomaExportSymbol[] {
  const fileMap = new Map<string, string>();
  for (const lib of libs) {
    fileMap.set(lib.filePath, lib.content);
  }

  // package.json の exports からエントリポイントとモジュール名を解決する
  const entryPoints: Array<{ moduleName: string; filePath: string }> = [];
  const pkgRaw = fileMap.get("file:///node_modules/koma-js/package.json");
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw) as {
        name?: string;
        exports?: Record<string, { types?: string }>;
      };
      const pkgName = pkg.name ?? "koma";
      for (const [subpath, target] of Object.entries(pkg.exports ?? {})) {
        if (!target?.types) continue;
        const moduleName = subpath === "." ? pkgName : `${pkgName}/${subpath.replace(/^\.\//, "")}`;
        const rel = target.types.replace(/^\.\//, "");
        entryPoints.push({
          moduleName,
          filePath: `file:///node_modules/koma-js/${rel}`,
        });
      }
    } catch {
      // package.json パース失敗時はフォールバック
    }
  }
  if (entryPoints.length === 0 && fileMap.has("file:///node_modules/koma-js/dist/index.d.ts")) {
    entryPoints.push({ moduleName: "koma", filePath: "file:///node_modules/koma-js/dist/index.d.ts" });
  }

  const results: KomaExportSymbol[] = [];
  const seen = new Set<string>();

  const addSymbol = (moduleName: string, name: string, kind: KomaSymbolKind): void => {
    const key = `${moduleName}:${name}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ name, module: moduleName, kind });
  };

  const visitFile = (moduleName: string, filePath: string, visitedFiles: Set<string>): void => {
    if (visitedFiles.has(filePath)) return;
    visitedFiles.add(filePath);
    const content = fileMap.get(filePath);
    if (!content) return;

    // 1. 直接の export declare ... / export interface / export type
    const directRegex =
      /export\s+(?:declare\s+)?(?:abstract\s+)?(class|function|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g;
    let m: RegExpExecArray | null;
    while ((m = directRegex.exec(content)) !== null) {
      const kw = m[1]!;
      const name = m[2]!;
      const kind: KomaSymbolKind =
        kw === "class"
          ? "class"
          : kw === "function"
            ? "function"
            : kw === "interface" || kw === "type"
              ? "type"
              : "const";
      addSymbol(moduleName, name, kind);
    }

    // 2. export * from "..."
    const starRegex = /export\s+\*\s+from\s+["']([^"']+)["']/g;
    while ((m = starRegex.exec(content)) !== null) {
      const target = resolveDtsPath(filePath, m[1]!);
      visitFile(moduleName, target, visitedFiles);
    }

    // 3. export [type] { ... } [from "..."]
    const namedRegex = /export\s+(type\s+)?\{([^}]*)\}(?:\s*from\s*["']([^"']+)["'])?/g;
    while ((m = namedRegex.exec(content)) !== null) {
      const isAllType = Boolean(m[1]);
      const inside = m[2] ?? "";
      const fromSpec = m[3];
      const targetContent = fromSpec ? fileMap.get(resolveDtsPath(filePath, fromSpec)) : content;

      for (const rawItem of inside.split(",")) {
        const trimmed = rawItem.trim();
        if (!trimmed) continue;
        const typePrefix = trimmed.startsWith("type ");
        const clean = typePrefix ? trimmed.slice(5).trim() : trimmed;
        const asParts = clean.split(/\s+as\s+/);
        const origName = asParts[0]?.trim();
        const exportedName = (asParts[1] ?? asParts[0])?.trim();
        if (!exportedName || !origName) continue;

        const kind: KomaSymbolKind =
          isAllType || typePrefix ? "type" : detectDeclKind(targetContent, origName);
        addSymbol(moduleName, exportedName, kind);
      }
    }
  };

  for (const entry of entryPoints) {
    visitFile(entry.moduleName, entry.filePath, new Set<string>());
  }

  return results;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function offsetToLineColumn(text: string, offset: number): { lineNumber: number; column: number } {
  const before = text.slice(0, offset);
  const lines = before.split("\n");
  return {
    lineNumber: lines.length,
    column: (lines[lines.length - 1]?.length ?? 0) + 1,
  };
}

/**
 * 指定シンボルが対象モジュールからすでに import されているか判定する
 */
export function isSymbolImported(code: string, symbolName: string, moduleName: string): boolean {
  const modRegex = new RegExp(
    `import\\s+(?:type\\s+)?\\{([^}]*)\\}\\s+from\\s+["']${escapeRegExp(moduleName)}["']`,
    "g",
  );
  let match: RegExpExecArray | null;
  const symRegex = new RegExp(
    `(?:^|,)\\s*(?:type\\s+)?${escapeRegExp(symbolName)}(?:\\s+as\\s+\\w+)?\\s*(?:,|$)`,
  );

  while ((match = modRegex.exec(code)) !== null) {
    const inside = match[1] ?? "";
    if (symRegex.test(inside)) {
      return true;
    }
  }
  return false;
}

/**
 * 指定シンボルを import 文へ自動追加するための編集箇所を計算する（すでに import 済みなら null）
 */
export function buildAutoImportEdit(
  code: string,
  symbol: KomaExportSymbol,
): TextEditDescriptor | null {
  if (isSymbolImported(code, symbol.name, symbol.module)) {
    return null;
  }

  const specifier = symbol.kind === "type" ? `type ${symbol.name}` : symbol.name;
  const existingRegex = new RegExp(
    `import\\s+\\{([^}]*)\\}\\s+from\\s+["']${escapeRegExp(symbol.module)}["']`,
  );
  const existingMatch = existingRegex.exec(code);

  if (existingMatch && existingMatch.index !== undefined) {
    const fullMatch = existingMatch[0];
    const closeBraceOffset = existingMatch.index + fullMatch.indexOf("}");
    const inside = existingMatch[1] ?? "";
    const trimmedInside = inside.trim();
    const pos = offsetToLineColumn(code, closeBraceOffset);
    const insertText = trimmedInside.length === 0 ? ` ${specifier} ` : `, ${specifier}`;

    if (trimmedInside.length > 0 && inside.endsWith(" ")) {
      const beforeSpaceOffset = closeBraceOffset - 1;
      const beforeSpacePos = offsetToLineColumn(code, beforeSpaceOffset);
      return {
        range: {
          startLineNumber: beforeSpacePos.lineNumber,
          startColumn: beforeSpacePos.column,
          endLineNumber: beforeSpacePos.lineNumber,
          endColumn: beforeSpacePos.column,
        },
        text: `, ${specifier}`,
      };
    }

    return {
      range: {
        startLineNumber: pos.lineNumber,
        startColumn: pos.column,
        endLineNumber: pos.lineNumber,
        endColumn: pos.column,
      },
      text: insertText,
    };
  }

  // 既存 import がない場合は最後の import 文の次の行へ挿入する
  const anyImportRegex = /^import\s+[^\r\n]*$/gm;
  let lastImportEndLine = 0;
  let m: RegExpExecArray | null;
  while ((m = anyImportRegex.exec(code)) !== null) {
    const endPos = offsetToLineColumn(code, m.index + m[0].length);
    lastImportEndLine = endPos.lineNumber;
  }

  const insertLine = lastImportEndLine + 1;
  return {
    range: {
      startLineNumber: insertLine,
      startColumn: 1,
      endLineNumber: insertLine,
      endColumn: 1,
    },
    text: `import { ${specifier} } from "${symbol.module}";\n`,
  };
}
