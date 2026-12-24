import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

// リポジトリルートの changelogs/ から Docusaurus 用のリリースノートページを生成するスクリプト
const docsWebRoot = resolve(import.meta.dirname, "..");
const repoRoot = resolve(docsWebRoot, "../..");
const changelogsDir = join(repoRoot, "changelogs");
const outDir = join(docsWebRoot, "docs/releases");

/** セマンティックバージョン文字列（v0.4.0 等）を比較して降順に並べる */
function compareVersionsDesc(a, b) {
  const parse = (v) =>
    v
      .replace(/^v/, "")
      .replace(/\.md$/, "")
      .split(".")
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const entries = [];
const seriesDirs = readdirSync(changelogsDir, { withFileTypes: true }).filter((d) =>
  d.isDirectory(),
);

for (const dir of seriesDirs) {
  const seriesPath = join(changelogsDir, dir.name);
  const files = readdirSync(seriesPath).filter((f) => f.endsWith(".md"));
  for (const file of files) {
    const version = file.replace(/\.md$/, "");
    const raw = readFileSync(join(seriesPath, file), "utf8");
    const firstLine = raw.split(/\r?\n/)[0] ?? "";
    entries.push({ version, raw, heading: firstLine.replace(/^#\s*/, "") });
  }
}

entries.sort((a, b) => compareVersionsDesc(a.version, b.version));

// 一覧ページ（docs/releases/index.md）を生成
const indexLines = [
  "---",
  "sidebar_position: 1",
  "title: リリースノート一覧",
  "---",
  "",
  "# リリースノート一覧",
  "",
  "各バージョンの変更内容・追加機能の一覧です。",
  "",
  ...entries.map((e) => `- [${e.heading || e.version}](./${e.version}.md)`),
  "",
];
writeFileSync(join(outDir, "index.md"), indexLines.join("\n"), "utf8");

// 各バージョンページを生成（新しいバージョンがサイドバーの上に来るよう position を設定）
entries.forEach((entry, index) => {
  const frontmatter = [
    "---",
    `sidebar_position: ${index + 2}`,
    `title: ${entry.version}`,
    "---",
    "",
  ].join("\n");
  writeFileSync(join(outDir, `${entry.version}.md`), `${frontmatter}${entry.raw}`, "utf8");
});

console.log(`[sync-releases] ${entries.length} 件のリリースノートを同期しました。`);

