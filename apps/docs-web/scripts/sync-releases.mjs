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

const entriesByPkg = new Map();
const pkgDirs = readdirSync(changelogsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .sort((a, b) => a.name.localeCompare(b.name));

for (const pkgDir of pkgDirs) {
  const pkg = pkgDir.name;
  const pkgPath = join(changelogsDir, pkg);
  const seriesDirs = readdirSync(pkgPath, { withFileTypes: true }).filter((d) =>
    d.isDirectory(),
  );
  const pkgEntries = [];

  for (const dir of seriesDirs) {
    const seriesPath = join(pkgPath, dir.name);
    const files = readdirSync(seriesPath).filter((f) => f.endsWith(".md"));
    for (const file of files) {
      const version = file.replace(/\.md$/, "");
      const raw = readFileSync(join(seriesPath, file), "utf8");
      const firstLine = raw.split(/\r?\n/)[0] ?? "";
      pkgEntries.push({ pkg, version, raw, heading: firstLine.replace(/^#\s*/, "") });
    }
  }

  pkgEntries.sort((a, b) => compareVersionsDesc(a.version, b.version));
  if (pkgEntries.length > 0) {
    entriesByPkg.set(pkg, pkgEntries);
  }
}

// 一覧ページ（docs/releases/index.md）を生成
const indexLines = [
  "---",
  "sidebar_position: 1",
  "title: リリースノート一覧",
  "---",
  "",
  "# リリースノート一覧",
  "",
  "各パッケージ・バージョンの変更内容・追加機能の一覧です。",
  "",
];

let totalCount = 0;
for (const [pkg, pkgEntries] of entriesByPkg.entries()) {
  const pkgOutDir = join(outDir, pkg);
  mkdirSync(pkgOutDir, { recursive: true });

  indexLines.push(`## ${pkg}`);
  indexLines.push("");
  for (const e of pkgEntries) {
    indexLines.push(`- [${e.heading || e.version}](./${pkg}/${e.version}.md)`);
  }
  indexLines.push("");

  // 各バージョンページを生成（新しいバージョンがサイドバーの上に来るよう position を設定）
  pkgEntries.forEach((entry, index) => {
    const frontmatter = [
      "---",
      `sidebar_position: ${index + 1}`,
      `title: ${entry.version}`,
      "---",
      "",
    ].join("\n");
    writeFileSync(join(pkgOutDir, `${entry.version}.md`), `${frontmatter}${entry.raw}`, "utf8");
    totalCount += 1;
  });
}

writeFileSync(join(outDir, "index.md"), indexLines.join("\n"), "utf8");

console.log(`[sync-releases] ${totalCount} 件のリリースノートを同期しました。`);

