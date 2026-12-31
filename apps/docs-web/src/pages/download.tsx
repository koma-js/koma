import Link from "@docusaurus/Link";
import Layout from "@theme/Layout";
import type { ReactNode } from "react";

export default function Download(): ReactNode {
  return (
    <Layout title="ダウンロード" description="koma Studio（デスクトップ GUI エンジン）のダウンロード案内">
      <main className="container" style={{ padding: "3rem 1.5rem", maxWidth: "52rem" }}>
        <h1>koma Studio ダウンロード</h1>
        <p>
          <strong>koma Studio</strong> は、<code>koma.js</code> フレームワークの上で動作する
          Electron 製のデスクトップ統合開発環境（GUI エンジン）です。
        </p>

        <div
          style={{
            padding: "1.5rem",
            borderRadius: "8px",
            border: "1px solid var(--ifm-color-emphasis-300)",
            margin: "2rem 0",
          }}
        >
          <h2 style={{ marginTop: 0 }}>最新版：koma Studio v0.5.0</h2>
          <p>
            4ペインのビジュアルエディタ、内蔵 Monaco TypeScript エディタ、プレハブ機能、
            <code>TileMap</code> / <code>ParticleSystem</code> / <code>AnimatedSprite</code> / <code>Timer</code> 編集、Web・デスクトップアプリ書き出しに対応しています。
          </p>
          <ul>
            <li><strong>Windows</strong>：<code>koma Studio Setup x.x.x.exe</code>（NSIS インストーラ）</li>
            <li><strong>macOS</strong>：<code>koma Studio-x.x.x.dmg</code></li>
            <li><strong>Linux</strong>：<code>koma Studio-x.x.x.AppImage</code></li>
          </ul>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "1rem" }}>
            <a
              className="button button--primary"
              href="https://github.com/koma-js/koma/releases"
              target="_blank"
              rel="noreferrer"
            >
              GitHub Releases からダウンロード
            </a>
            <Link className="button button--secondary" to="/docs/studio/intro">
              Studio ガイドを読む
            </Link>
            <Link className="button button--secondary" to="/docs/studio/tutorial-coin-game">
              チュートリアルを試す
            </Link>
          </div>
        </div>

        <h2>コードベースで始める</h2>
        <p>
          フレームワーク単体（<code>packages/koma</code>）を使ってコードだけで開発することもできます。
        </p>
        <Link className="button button--outline button--primary" to="/docs/guide/intro">
          フレームワーク クイックスタートを見る
        </Link>
      </main>
    </Layout>
  );
}
