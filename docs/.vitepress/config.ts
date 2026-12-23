import { type DefaultTheme, defineConfig } from "vitepress";
import { generateLlmsFiles, markdownUrl } from "./scripts/llms.ts";

const REPO = "https://github.com/fleet-sdk/fleet";
const SITE_URL = "https://fleet-sdk.github.io/fleet/";

export default defineConfig({
  lang: "en-US",
  title: "Fleet SDK",
  description: "Fluent Ergo Toolset: a TypeScript SDK for building on the Ergo blockchain.",
  base: "/fleet/",
  cleanUrls: true,
  lastUpdated: true,
  srcExclude: ["OUTLINE.md", "STYLE_GUIDE.md", "MIGRATION_NOTICE.md", "DOCS_TODO.md"],
  sitemap: { hostname: SITE_URL },
  head: [["meta", { name: "theme-color", content: "#ff5e18" }]],

  // Point agents that land on an HTML page to its Markdown version.
  transformHead({ pageData }) {
    if (pageData.isNotFound || pageData.relativePath === "404.md") return;
    const href = markdownUrl(pageData.relativePath, SITE_URL);
    return [["link", { rel: "alternate", type: "text/markdown", href }]];
  },

  buildEnd({ srcDir, outDir, pages, site }) {
    generateLlmsFiles({
      srcDir,
      outDir,
      pages,
      siteUrl: SITE_URL,
      title: site.title,
      description: site.description,
      sidebar: [
        ...sidebarGuide(),
        ...sidebarApi().map((section) => ({ ...section, text: `API: ${section.text}` }))
      ]
    });
  },

  themeConfig: {
    nav: nav(),
    sidebar: {
      "/api/": sidebarApi(),
      "/": sidebarGuide()
    },
    socialLinks: [{ icon: "github", link: REPO }],
    search: { provider: "local" },
    editLink: {
      pattern: `${REPO}/edit/master/docs/:path`,
      text: "Edit this page on GitHub"
    },
    lastUpdated: {
      text: "Last updated",
      formatOptions: { dateStyle: "medium" }
    },
    outline: { level: [2, 3], label: "On this page" },
    footer: {
      message: "Released under the MIT License.",
      copyright: "Copyright © 2022-present capt-nemo429"
    }
  }
});

function nav(): DefaultTheme.NavItem[] {
  return [
    {
      text: "Guide",
      link: "/guide/introduction",
      activeMatch: "^/(guide|getting-started|transaction-building|token-burning|wallet-interaction)"
    },
    { text: "Ergo Essentials", link: "/ergo/", activeMatch: "^/ergo/" },
    { text: "Cookbook", link: "/cookbook/", activeMatch: "^/cookbook/" },
    { text: "API", link: "/api/", activeMatch: "^/api/" },
    {
      text: "More",
      items: [
        {
          items: [
            { text: "Best Practices", link: "/best-practices/security" },
            { text: "FAQ & Troubleshooting", link: "/faq" },
            { text: "Migration & Changelog", link: "/migration" }
          ]
        },
        {
          items: [
            { text: "Releases", link: `${REPO}/releases` },
            { text: "Contributing", link: `${REPO}/blob/master/CONTRIBUTING.md` }
          ]
        }
      ]
    }
  ];
}

function sidebarGuide(): DefaultTheme.SidebarItem[] {
  return [
    {
      text: "Introduction",
      items: [
        { text: "What is Fleet SDK?", link: "/guide/introduction" },
        { text: "Getting Started", link: "/getting-started" },
        { text: "Using AI Assistants", link: "/guide/ai-assistants" }
      ]
    },
    {
      text: "Ergo Essentials",
      collapsed: false,
      items: [
        { text: "Ergo and the eUTXO Model", link: "/ergo/" },
        { text: "Boxes, Registers, and Tokens", link: "/ergo/boxes" },
        { text: "Amounts and Decimals", link: "/ergo/amounts" },
        { text: "Transactions and Fees", link: "/ergo/transactions" },
        { text: "Addresses and Networks", link: "/ergo/addresses" },
        { text: "Contracts and ErgoScript", link: "/ergo/contracts" },
        { text: "Wallets and Standards", link: "/ergo/wallets" }
      ]
    },
    {
      text: "Essentials",
      items: [
        { text: "Building Transactions", link: "/transaction-building" },
        { text: "Sending and Minting Tokens", link: "/guide/tokens" },
        { text: "Burning Tokens", link: "/token-burning" },
        { text: "Storing Data in Registers", link: "/guide/registers" },
        { text: "Working with Addresses", link: "/guide/addresses" },
        { text: "Wallet Interaction", link: "/wallet-interaction" }
      ]
    },
    {
      text: "Advanced",
      items: [
        { text: "Controlling Input Selection", link: "/guide/input-selection" },
        { text: "Spending from Contracts", link: "/guide/contract-interaction" },
        { text: "Chaining Transactions", link: "/guide/chaining-transactions" },
        { text: "Writing Plugins", link: "/guide/plugins" },
        { text: "Compiling Contracts", link: "/guide/compiling-contracts" },
        { text: "Serializing Sigma Data", link: "/guide/serialization" },
        { text: "Keys and Signing", link: "/guide/keys-and-signing" },
        { text: "Reading the Blockchain", link: "/guide/blockchain-providers" },
        { text: "Testing Contracts", link: "/guide/testing-contracts" },
        { text: "Hashing and Encoding", link: "/guide/crypto" }
      ]
    },
    {
      text: "Plugins",
      items: [
        { text: "Babel Fees", link: "/guide/babel-fees" },
        { text: "AgeUSD (SigmaUSD)", link: "/guide/ageusd" }
      ]
    },
    {
      text: "Cookbook",
      collapsed: true,
      items: [
        { text: "Overview", link: "/cookbook/" },
        { text: "Send ERG from a Wallet", link: "/cookbook/send-erg" },
        { text: "Pay Many Recipients", link: "/cookbook/airdrop" },
        { text: "Mint a Token", link: "/cookbook/mint-token" },
        { text: "Mint a Picture NFT", link: "/cookbook/mint-nft" },
        { text: "Burn Tokens", link: "/cookbook/burn-tokens" },
        { text: "Store and Read Register Data", link: "/cookbook/register-data" },
        { text: "Consolidate Small Boxes", link: "/cookbook/consolidate-utxos" },
        { text: "Sign on a Server", link: "/cookbook/server-side-signing" },
        { text: "Pay Fees with Tokens", link: "/cookbook/babel-fee-payment" },
        { text: "Test a Time-Locked Contract", link: "/cookbook/time-locked-contract" }
      ]
    },
    {
      text: "Best Practices",
      collapsed: true,
      items: [
        { text: "Security", link: "/best-practices/security" },
        { text: "Fees and Box Values", link: "/best-practices/fees" },
        { text: "Handling Errors", link: "/best-practices/error-handling" },
        { text: "Testing", link: "/best-practices/testing" }
      ]
    },
    {
      text: "More",
      items: [
        { text: "FAQ & Troubleshooting", link: "/faq" },
        { text: "Migration & Changelog", link: "/migration" }
      ]
    }
  ];
}

function sidebarApi(): DefaultTheme.SidebarItem[] {
  return [
    { text: "Overview", link: "/api/" },
    {
      text: "@fleet-sdk/core",
      items: [
        { text: "TransactionBuilder", link: "/api/core/transaction-builder" },
        { text: "OutputBuilder", link: "/api/core/output-builder" },
        { text: "Box Selection", link: "/api/core/box-selection" },
        { text: "Models", link: "/api/core/models" },
        { text: "Errors and Constants", link: "/api/core/errors" }
      ]
    },
    {
      text: "Packages",
      items: [
        { text: "@fleet-sdk/common", link: "/api/common" },
        { text: "@fleet-sdk/crypto", link: "/api/crypto" },
        { text: "@fleet-sdk/serializer", link: "/api/serializer" },
        { text: "@fleet-sdk/wallet", link: "/api/wallet" },
        { text: "@fleet-sdk/compiler", link: "/api/compiler" },
        { text: "@fleet-sdk/mock-chain", link: "/api/mock-chain" },
        { text: "@fleet-sdk/blockchain-providers", link: "/api/blockchain-providers" }
      ]
    },
    {
      text: "Plugins",
      items: [
        { text: "@fleet-sdk/babel-fees-plugin", link: "/api/babel-fees-plugin" },
        { text: "@fleet-sdk/ageusd-plugin", link: "/api/ageusd-plugin" }
      ]
    }
  ];
}
