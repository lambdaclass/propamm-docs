// The PropAMM posts live on the LambdaClass blog under the `propamm` tag.
// Read that tag's Atom feed and write generated/blog.md, a list of the posts
// (title, date and first paragraph, linking to the blog) that pages/blog/
// includes.

import { mkdir, writeFile } from "node:fs/promises";

const FEED = "https://blog.lambdaclass.com/tag/propamm/atom.xml";
const OUT = new URL("../generated/", import.meta.url);
const SUMMARY_LENGTH = 280;

const res = await fetch(FEED);
if (!res.ok) throw new Error(`${FEED}: ${res.status} ${res.statusText}`);
const feed = await res.text();

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
    e[0] !== "#" ? (NAMED[e.toLowerCase()] ?? m)
    : String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))),
  );
const text = (html) => decode(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
const tag = (xml, name) => xml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`))?.[1];

// Markdown syntax in feed text would otherwise be rendered. (Vue's `{{ }}` is
// handled by the v-pre wrapper in pages/blog/index.md.)
const escape = (s) => s.replace(/[\\`*_[\]<>|]/g, "\\$&");

// The post's first paragraph, cut at a sentence end (or a word) if it's long.
function summary(content) {
  const first = text(content.match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? "");
  if (first.length <= SUMMARY_LENGTH) return first;
  const cut = first.slice(0, SUMMARY_LENGTH);
  const sentence = cut.lastIndexOf(". ");
  return sentence >= 60 ? cut.slice(0, sentence + 1) : `${cut.replace(/\s+\S*$/, "")}…`;
}

const posts = [...feed.matchAll(/<entry\b[\s\S]*?<\/entry>/g)]
  .map(([entry]) => ({
    title: text(tag(entry, "title") ?? ""),
    url: entry.match(/<link\b[^>]*rel="alternate"[^>]*href="([^"]+)"/)?.[1],
    date: new Date(tag(entry, "published") ?? tag(entry, "updated")),
    summary: summary(decode(tag(entry, "content") ?? "")),
  }))
  .filter((post) => post.title && post.url && !Number.isNaN(post.date.getTime()))
  .sort((a, b) => b.date - a.date);

if (posts.length === 0) throw new Error(`${FEED}: no posts found`);

const formatDate = (date) =>
  date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const markdown = posts
  .map((post) => `## [${escape(post.title)}](${post.url})\n\n*${formatDate(post.date)}*\n\n${escape(post.summary)}\n`)
  .join("\n");

await mkdir(OUT, { recursive: true });
await writeFile(new URL("blog.md", OUT), markdown);
console.log(`blog: ${posts.length} posts from ${FEED}`);
