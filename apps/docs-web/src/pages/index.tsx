import Link from "@docusaurus/Link";
import useBaseUrl from "@docusaurus/useBaseUrl";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import Layout from "@theme/Layout";
import type { ReactNode } from "react";

const features = [
  {
    title: "初心者でもかんたん × コーディングの爽快感",
    description:
      "Canvas 初期化やゲームループ、アセット読み込みはランタイムが引き受けます。ゲームの面白さに直結するロジックを自分のコードで素直に書けます。",
  },
  {
    title: "ハイブリッド API（関数フック ＋ クラス継承）",
    description:
      "最初は数行の関数フックでサクッと動かし、規模が大きくなったらクラス継承で綺麗に整理。どちらのスタイルも同じノードツリー上で混在できます。",
  },
  {
    title: "koma Studio 連携を見据えた設計",
    description:
      "型安全な Signal イベント、E1xxx〜E4xxx のエラーコード体系、JSON シリアライズ境界（SceneLoader）を備え、将来の GUI エディタともシームレスに繋がります。",
  },
];

export default function Home(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  const heroLogoUrl = useBaseUrl("/img/logo-dark.svg");

  return (
    <Layout title={siteConfig.title} description={siteConfig.tagline}>
      <header
        style={{
          padding: "4.5rem 1.5rem",
          textAlign: "center",
          backgroundColor: "#0b101b",
          color: "#ffffff",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
        }}
      >
        <div className="container">
          <img
            src={heroLogoUrl}
            alt="koma.js"
            style={{
              height: "84px",
              width: "auto",
              marginBottom: "1.5rem",
            }}
          />
          <p
            style={{
              fontSize: "1.2rem",
              color: "#cbd5e1",
              maxWidth: "42rem",
              margin: "0 auto 2.25rem",
              lineHeight: 1.7,
            }}
          >
            {siteConfig.tagline}
          </p>
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}>
            <Link className="button button--primary button--lg" to="/docs/guide/intro">
              ガイドを読む（クイックスタート）
            </Link>
            <Link
              className="button button--outline button--lg"
              style={{ color: "#ffffff", borderColor: "rgba(255, 255, 255, 0.4)" }}
              to="/playground"
            >
              プレイグラウンドで試す
            </Link>
            <Link
              className="button button--outline button--lg"
              style={{ color: "#ffffff", borderColor: "rgba(255, 255, 255, 0.4)" }}
              to="/download"
            >
              koma Studio ダウンロード
            </Link>
          </div>
        </div>
      </header>

      <main style={{ padding: "3.5rem 0" }}>
        <div className="container">
          <div className="row">
            {features.map((item) => (
              <div key={item.title} className="col col--4" style={{ marginBottom: "1.5rem" }}>
                <div
                  style={{
                    height: "100%",
                    padding: "1.75rem",
                    borderRadius: "12px",
                    border: "1px solid var(--ifm-color-emphasis-200)",
                    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.04)",
                  }}
                >
                  <h3 style={{ marginBottom: "0.75rem" }}>{item.title}</h3>
                  <p style={{ marginBottom: 0, lineHeight: 1.7 }}>{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </Layout>
  );
}
