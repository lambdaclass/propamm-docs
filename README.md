# PropAMM docs

[Read the documentation](https://lambdaclass.github.io/propamm-docs/) for
market makers running a pool and developers routing swaps.

For LLMs and agents, the site also publishes
[`llms.txt`](https://lambdaclass.github.io/propamm-docs/llms.txt) (an index),
[`llms-full.txt`](https://lambdaclass.github.io/propamm-docs/llms-full.txt) (every
page in one file) and a Markdown copy of each page (`router/gas` →
`router/gas.md`, `router/` → `router.md`). The sitemap is at `sitemap.xml`.

| Pages | Source |
|---|---|
| `pages/propamms/` | Maker and taker guides |
| `pages/factory/` | [Factory contracts and quote updater](https://github.com/lambdaclass/propamm-factory) |
| `pages/router/` | [Router contracts](https://github.com/lambdaclass/propamm-router-contracts) |
| `pages/typescript/`, `pages/rust/`, `pages/python/` | [Router SDKs](https://github.com/lambdaclass/propamm-router-contracts/tree/main/sdk) |

When a code change affects a guide or example, update the corresponding page here.

## Local development

```bash
pnpm install
pnpm dev     # http://localhost:5173
pnpm build   # production build and internal link check
```

The dev and build commands copy the SDK changelogs from the router repository's `main`
branch into `generated/`. Set `ROUTER_REPO` to read a local checkout or
`ROUTER_REF` to fetch a different Git ref. They also read the
[LambdaClass blog's `propamm` tag](https://blog.lambdaclass.com/tag/propamm/) feed
into `generated/blog.md`, the post list on the Blog page.

## Publishing

Pushes to `main` deploy to GitHub Pages. A daily build picks up SDK changelog
updates and new blog posts. To publish sooner, run the Deploy workflow or dispatch
`sources-updated` to this repository.
