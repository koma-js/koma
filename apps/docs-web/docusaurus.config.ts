import type * as Preset from "@docusaurus/preset-classic";
import type { Config } from "@docusaurus/types";

const config: Config = {
  title: "koma.js",
  tagline: "初心者でもかんたんに作れて、コーディングの爽快感がある 2D ゲームフレームワーク & エンジン",
  url: "https://koma-js.github.io",
  baseUrl: "/koma/",

  organizationName: "koma-js",
  projectName: "koma",
  favicon: "img/favicon.svg",

  onBrokenLinks: "warn",
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: "warn",
    },
  },

  i18n: {
    defaultLocale: "ja",
    locales: ["ja"],
  },

  themes: [
    [
      "@easyops-cn/docusaurus-search-local",
      {
        hashed: true,
        language: ["en", "ja"],
        indexBlog: false,
        docsRouteBasePath: "/docs",
        highlightSearchTermsOnTargetPage: true,
        explicitSearchResultPath: true,
      },
    ],
  ],

  presets: [
    [
      "classic",
      {
        docs: {
          sidebarPath: "./sidebars.ts",
          editUrl: "https://github.com/koma-js/koma/tree/main/apps/docs-web/",
        },
        blog: false,
        theme: {
          customCss: "./src/css/custom.css",
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: "img/ogp-image.png",
    navbar: {
      title: "",
      logo: {
        alt: "koma.js",
        src: "img/logo-light.svg",
        srcDark: "img/logo-dark.svg",
      },
      items: [
        {
          type: "docSidebar",
          sidebarId: "guideSidebar",
          position: "left",
          label: "ガイド",
        },
        {
          type: "docSidebar",
          sidebarId: "studioSidebar",
          position: "left",
          label: "Studio",
        },
        {
          to: "/playground",
          label: "プレイグラウンド",
          position: "left",
        },
        {
          type: "docSidebar",
          sidebarId: "apiSidebar",
          position: "left",
          label: "API",
        },
        {
          type: "docSidebar",
          sidebarId: "errorsSidebar",
          position: "left",
          label: "エラー一覧",
        },
        {
          type: "docSidebar",
          sidebarId: "releasesSidebar",
          position: "left",
          label: "リリースノート",
        },
        {
          to: "/download",
          label: "ダウンロード",
          position: "left",
        },
        {
          href: "https://github.com/koma-js/koma/releases",
          label: "v0.4.1",
          position: "right",
        },
        {
          href: "https://github.com/koma-js/koma",
          label: "GitHub",
          position: "right",
        },
      ],
    },
    footer: {
      style: "dark",
      links: [
        {
          title: "ドキュメント",
          items: [
            { label: "はじめに", to: "/docs/guide/intro" },
            { label: "プレイグラウンド", to: "/playground" },
            { label: "API リファレンス", to: "/docs/api" },
            { label: "エラーコード一覧", to: "/docs/errors" },
          ],
        },
        {
          title: "プロダクト",
          items: [
            { label: "koma Studio ダウンロード", to: "/download" },
            { label: "リリースノート", to: "/docs/releases" },
            { label: "GitHub Releases", href: "https://github.com/koma-js/koma/releases" },
          ],
        },
        {
          title: "コミュニティ",
          items: [{ label: "GitHub", href: "https://github.com/koma-js/koma" }],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} koma-js. Built with Docusaurus.`,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
