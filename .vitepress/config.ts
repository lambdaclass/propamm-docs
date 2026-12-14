import { defineConfig, type DefaultTheme } from "vitepress";
import llmstxt from "vitepress-plugin-llms";
import { absolutizeLlmsLinks } from "./llms-links";

// `base` is set by the Pages deploy workflow (project sites serve at /<repo>/).
// VitePress requires a leading and trailing slash, so normalize BASE_PATH.
const base = process.env.BASE_PATH ? `${process.env.BASE_PATH}/` : "/";

const REPO = "https://github.com/lambdaclass/propamm-docs";

// The three SDKs share one surface, so their sidebars differ only in the
// language's own names for two of the router calls.
function sdkSidebar(
  sdk: "typescript" | "rust" | "python",
  text: string,
  calls: { getQuotes: string; waitForSwap: string },
): DefaultTheme.SidebarItem[] {
  const p = `/${sdk}`;
  return [
    {
      text,
      items: [
        { text: "Installation", link: `${p}/installation` },
        { text: "Getting started", link: `${p}/getting-started` },
      ],
    },
    {
      text: "Router",
      collapsed: false,
      items: [
        { text: "quote", link: `${p}/router/quote` },
        { text: calls.getQuotes, link: `${p}/router/${calls.getQuotes}` },
        { text: "swap", link: `${p}/router/swap` },
        { text: calls.waitForSwap, link: `${p}/router/${calls.waitForSwap}` },
        { text: "approve", link: `${p}/router/approve` },
        { text: "allowance", link: `${p}/router/allowance` },
        { text: "Views", link: `${p}/router/views` },
      ],
    },
    {
      text: "State overrides",
      collapsed: false,
      items: [
        { text: "OverridesWsSource", link: `${p}/overrides/ws-source` },
        { text: "OverridesRpcSource", link: `${p}/overrides/rpc-source` },
        { text: "Utilities", link: `${p}/overrides/utilities` },
      ],
    },
    {
      text: "Price levels",
      collapsed: false,
      items: [
        { text: "PriceLevels", link: `${p}/prices/price-levels` },
        { text: "PriceLevelsWsSource", link: `${p}/prices/ws-source` },
        { text: "PriceLevelsRpcSource", link: `${p}/prices/rpc-source` },
        { text: "Utilities", link: `${p}/prices/utilities` },
      ],
    },
    {
      text: "Reference",
      items: [
        { text: "Helpers", link: `${p}/helpers` },
        { text: "Types", link: `${p}/types` },
        { text: "Changelog", link: `${p}/changelog` },
      ],
    },
  ];
}

const sdks = {
  typescript: sdkSidebar("typescript", "TypeScript SDK", {
    getQuotes: "getQuotes",
    waitForSwap: "waitForSwap",
  }),
  rust: sdkSidebar("rust", "Rust SDK", {
    getQuotes: "get_quotes",
    waitForSwap: "wait_for_swap",
  }),
  python: sdkSidebar("python", "Python SDK", {
    getQuotes: "get_quotes",
    waitForSwap: "wait_for_swap",
  }),
};

const concepts: DefaultTheme.SidebarItem[] = [
  {
    text: "Concepts",
    items: [
      { text: "What is a PropAMM?", link: "/propamms/" },
      { text: "Makers", link: "/propamms/makers" },
      { text: "Takers", link: "/propamms/takers" },
    ],
  },
  {
    text: "Build",
    items: [
      { text: "Factory: run a PropAMM", link: "/factory/" },
      { text: "Router: route swaps", link: "/router/" },
      { text: "TypeScript SDK", link: "/typescript/getting-started" },
      { text: "Rust SDK", link: "/rust/getting-started" },
      { text: "Python SDK", link: "/python/getting-started" },
    ],
  },
];

const factory: DefaultTheme.SidebarItem[] = [
  {
    text: "Factory",
    items: [
      { text: "Overview", link: "/factory/" },
      { text: "Deploy a PropAMM", link: "/factory/production" },
      { text: "Contracts", link: "/factory/contracts" },
    ],
  },
  {
    text: "Quote updater",
    items: [
      { text: "Overview", link: "/factory/quote-updater/" },
      { text: "Configuration", link: "/factory/quote-updater/configuration" },
      { text: "Builders", link: "/factory/quote-updater/builders" },
      { text: "Price sources", link: "/factory/quote-updater/price-sources" },
      { text: "Circuit breaker", link: "/factory/quote-updater/circuit-breaker" },
      { text: "Changing the config", link: "/factory/quote-updater/reloading" },
      { text: "Backoffice API", link: "/factory/quote-updater/backoffice" },
      { text: "Monitoring", link: "/factory/quote-updater/monitoring" },
      { text: "Testing", link: "/factory/quote-updater/testing" },
    ],
  },
  {
    text: "Pricing",
    items: [
      { text: "Pricing models", link: "/factory/pricing/" },
      { text: "<code>feed</code> and <code>fixed</code>", link: "/factory/pricing/feed-and-fixed" },
      { text: "<code>volatile</code>", link: "/factory/pricing/volatile" },
      { text: "Building your own updater", link: "/factory/pricing/custom" },
      { text: "Tokenized stocks", link: "/factory/pricing/stocks" },
    ],
  },
  {
    text: "Security",
    items: [{ text: "Audits", link: "/factory/audits" }],
  },
];

const router: DefaultTheme.SidebarItem[] = [
  {
    text: "PropAMMRouter",
    items: [
      { text: "Overview", link: "/router/" },
      { text: "Contract reference", link: "/router/contract" },
      { text: "Split routing", link: "/router/split-routing" },
      { text: "Quoting with state overrides", link: "/router/state-overrides" },
      { text: "PropAMM interface rationale", link: "/router/propamm-interface" },
      { text: "Gas overhead", link: "/router/gas" },
    ],
  },
  {
    text: "Operations",
    items: [
      { text: "Deployment", link: "/router/deployment" },
      { text: "Access manager", link: "/router/access-manager" },
      { text: "Pausing and upgrades", link: "/router/operations" },
      { text: "Safe operations", link: "/router/safe-operations" },
    ],
  },
  {
    text: "SDKs",
    items: [
      { text: "TypeScript", link: "/typescript/getting-started" },
      { text: "Rust", link: "/rust/getting-started" },
      { text: "Python", link: "/python/getting-started" },
    ],
  },
  {
    text: "Security",
    items: [{ text: "Audits", link: "/router/audits" }],
  },
];

// llms.txt has a single table of contents, so merge the per-section sidebars
// into one list: each area once, its groups titled with the area ("Rust SDK:
// Router") so the SDKs' same-named pages (`quote`, `swap`, ...) stay apart.
// The cross-link groups ("Build", "SDKs") would only repeat pages. Groups stay
// one level deep: vitepress-plugin-llms drops `base` from nested groups' links.
function llmsSections(area: string, [first, ...rest]: DefaultTheme.SidebarItem[]) {
  return [
    { text: area, items: first.items },
    ...rest.map((group) => ({ ...group, text: `${area}: ${group.text}` })),
  ];
}

const llmsSidebar: DefaultTheme.SidebarItem[] = [
  concepts[0],
  ...llmsSections("Factory", factory),
  ...llmsSections("Router", router.filter((group) => group.text !== "SDKs")),
  ...llmsSections("TypeScript SDK", sdks.typescript),
  ...llmsSections("Rust SDK", sdks.rust),
  ...llmsSections("Python SDK", sdks.python),
];

export default defineConfig({
  title: "PropAMM",
  description: "PropAMM documentation: the factory for makers, the router and SDKs for takers",
  base,
  // Content lives under pages/; routes mirror the file tree.
  srcDir: "pages",
  // Extensionless URLs (GitHub Pages resolves `/foo` -> `foo.html`).
  cleanUrls: true,
  sitemap: { hostname: "https://lambdaclass.github.io/propamm-docs/" },
  // Publishes llms.txt, llms-full.txt and a Markdown copy of every page.
  vite: {
    plugins: [
      llmstxt({
        sidebar: llmsSidebar,
        // A redirect stub to factory/production.
        ignoreFiles: ["factory/quickstart.md"],
      }),
    ],
  },
  buildEnd: (config) => absolutizeLlmsLinks(config.outDir, config.site.base),
  themeConfig: {
    nav: [
      { text: "Concepts", link: "/propamms/", activeMatch: "^/propamms/" },
      // The audits pages live under factory/ and router/ but get their own entry.
      { text: "Factory", link: "/factory/", activeMatch: "^/factory/(?!audits$)" },
      { text: "Router", link: "/router/", activeMatch: "^/router/(?!audits$)" },
      {
        text: "SDKs",
        activeMatch: "^/(typescript|rust|python)/",
        items: [
          { text: "TypeScript", link: "/typescript/getting-started" },
          { text: "Rust", link: "/rust/getting-started" },
          { text: "Python", link: "/python/getting-started" },
        ],
      },
      {
        text: "Audits",
        activeMatch: "^/(factory|router)/audits$",
        items: [
          { text: "Factory", link: "/factory/audits" },
          { text: "Router", link: "/router/audits" },
        ],
      },
      { text: "Blog", link: "/blog/", activeMatch: "^/blog/" },
      {
        text: "Repositories",
        items: [
          { text: "propamm-factory", link: "https://github.com/lambdaclass/propamm-factory" },
          { text: "propamm-router-contracts", link: "https://github.com/lambdaclass/propamm-router-contracts" },
          { text: "propamm-docs", link: REPO },
        ],
      },
    ],
    sidebar: {
      "/propamms/": concepts,
      "/factory/": factory,
      "/router/": router,
      "/typescript/": sdks.typescript,
      "/rust/": sdks.rust,
      "/python/": sdks.python,
    },
    outline: { level: [2, 3] },
    editLink: {
      pattern: `${REPO}/edit/main/pages/:path`,
      text: "Edit this page on GitHub",
    },
    socialLinks: [
      { icon: "github", link: REPO },
      { icon: "telegram", link: "https://t.me/+hM85cTk6OslmOGEx", ariaLabel: "Telegram" },
    ],
    search: {
      provider: "local",
      options: {
        // Same page names exist under every SDK (e.g. `quote`), and the
        // factory and router share some (Overview, Audits), so a bare search
        // result can't tell them apart. Prefix the first heading's text with
        // the section in the search index only (the rendered page is
        // unaffected) so results read e.g. "[Rust] quote".
        _render(src, env, md) {
          const html = md.render(src, env);
          if (env.frontmatter?.search === false) return "";
          const path: string = env.relativePath ?? "";
          const tags: [string, string][] = [
            ["typescript/", "TypeScript"],
            ["rust/", "Rust"],
            ["python/", "Python"],
            ["factory/", "Factory"],
            ["router/", "Router"],
          ];
          const tag = tags.find(([prefix]) => path.startsWith(prefix))?.[1];
          if (!tag) return html;
          // Inject the tag before the heading's anchor link, so the splitter
          // picks it up as part of the section title.
          return html.replace(
            /(<h[1-6][^>]*>)(.*?)(<a\b)/i,
            (_match, open, text, anchor) => `${open}[${tag}] ${text}${anchor}`,
          );
        },
      },
    },
  },
});
