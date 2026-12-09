import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, posix } from "node:path";

// Pages link with site routes (`/rust/types#x`, `./production`), which
// VitePress resolves against `base` when it renders HTML. vitepress-plugin-llms
// copies the Markdown as written, so in the per-page .md files and
// llms-full.txt those links would miss the `/propamm-docs` base and 404.
// After the build, rewrite each one to an absolute path with the base,
// pointing at the page's Markdown copy when there is one. Links that don't
// resolve to a built file are left as written.
export async function absolutizeLlmsLinks(outDir: string, base: string) {
  const files = new Set(
    (await readdir(outDir, { recursive: true })).map((f) => f.split("\\").join("/")),
  );

  // The route a Markdown copy was built from: `factory.md` is the `/factory/`
  // index page, `factory/production.md` is `/factory/production`.
  const routeOf = (md: string) => {
    const page = md.replace(/\.md$/, "");
    return files.has(`${page}/index.html`) ? `/${page}/` : `/${page}`;
  };

  const resolve = (target: string, route: string): string | undefined => {
    if (/^[a-z][a-z0-9+.-]*:|^#|^\/\//i.test(target)) return;
    const [, path, hash = ""] = target.match(/^([^#?]*)(.*)$/)!;
    if (!path.startsWith("/") && !path.startsWith(".")) return;
    const abs = path.startsWith("/") ? path : posix.join(posix.dirname(`${route}x`), path);
    const rel = abs.replace(/^\//, "").replace(/\/$/, "");
    if (rel && files.has(`${rel}.md`)) return `${base}${rel}.md${hash}`;
    if (!rel || files.has(rel) || files.has(`${rel}.html`) || files.has(`${rel}/index.html`)) {
      return `${base}${abs.replace(/^\//, "")}${hash}`;
    }
    // An image next to the page is bundled as assets/<name>.<hash>.<ext>.
    const { name, ext } = posix.parse(rel);
    const assets = [...files].filter(
      (f) => f.startsWith(`assets/${name}.`) && f.endsWith(ext) && f.split(".").length === 3,
    );
    if (ext && assets.length === 1) return `${base}${assets[0]}`;
  };

  // `pageAt` names a page's Markdown copy on the line where that page starts.
  const rewrite = (text: string, pageAt: (line: string, i: number) => string | undefined) => {
    let route = "/";
    let fence = false;
    return text
      .split("\n")
      .map((line, i) => {
        const page = pageAt(line, i);
        if (page) {
          route = routeOf(page);
          fence = false;
        }
        if (/^\s*(```|~~~)/.test(line)) fence = !fence;
        if (fence) return line;
        return line.replace(/\]\(([^)\s]+)/g, (m, target) => {
          const to = resolve(target, route);
          return to ? `](${to}` : m;
        });
      })
      .join("\n");
  };

  for (const file of files) {
    if (!file.endsWith(".md")) continue;
    const path = join(outDir, file);
    await writeFile(path, rewrite(await readFile(path, "utf8"), (_, i) => (i === 0 ? file : undefined)));
  }

  // llms-full.txt concatenates every page, each under a `url:` front matter
  // line naming its Markdown copy.
  if (files.has("llms-full.txt")) {
    const path = join(outDir, "llms-full.txt");
    const urlLine = new RegExp(`^url: ${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(.+\\.md)$`);
    const full = await readFile(path, "utf8");
    await writeFile(path, rewrite(full, (line) => line.match(urlLine)?.[1]));
  }
}
