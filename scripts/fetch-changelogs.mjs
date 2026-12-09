// The SDK changelogs ship inside their packages, so they stay in
// propamm-router-contracts (sdk/<lang>/CHANGELOG.md). Copy them into
// generated/changelogs/ before a build; each SDK's changelog page includes its
// copy.
//
// ROUTER_REPO=<path> reads them from a local checkout instead of GitHub, and
// ROUTER_REF (default `main`) picks the ref to fetch.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const SDKS = ["typescript", "rust", "python"];
const OUT = new URL("../generated/changelogs/", import.meta.url);
const ref = process.env.ROUTER_REF || "main";
const local = process.env.ROUTER_REPO;

async function read(sdk) {
  if (local) return readFile(join(local, "sdk", sdk, "CHANGELOG.md"), "utf8");
  const url = `https://raw.githubusercontent.com/lambdaclass/propamm-router-contracts/${ref}/sdk/${sdk}/CHANGELOG.md`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
  return res.text();
}

await mkdir(OUT, { recursive: true });
for (const sdk of SDKS) {
  await writeFile(new URL(`${sdk}.md`, OUT), await read(sdk));
  console.log(`changelog: ${sdk} from ${local ?? `propamm-router-contracts@${ref}`}`);
}
