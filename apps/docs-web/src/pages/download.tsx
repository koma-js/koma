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
          <h2 style={{ marginTop: 0 }}>現在のステータス：開発準備中（Coming Soon）</h2>
          <p>
            現在、コアフレームワーク（<code>koma v0.4.0</code>）の基盤およびシリアライズ境界の実装が完了し、
            <code>koma Studio</code> の開発に向けた準備を進めています。
          </p>
          <p style={{ marginBottom: 0 }}>
            インストーラ（Windows / macOS）が公開され次第、{" "}
            <a href="https://github.com/koma-js/koma/releases" target="_blank" rel="noreferrer">
              GitHub Releases
            </a>{" "}
            よりダウンロードできるようになります。
          </p>
        </div>

        <h2>コードベースで今すぐ始める</h2>
        <p>
          フレームワーク単体（<code>packages/koma</code>）はすでにご利用いただけます。
        </p>
        <Link className="button button--primary" to="/docs/guide/intro">
          クイックスタートを見る
        </Link>
      </main>
    </Layout>
  );
}
