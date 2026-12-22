import { readFile, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { createServer, normalizePath } from "vite";

const root = process.cwd();
const output = resolve(root, "dist");
const shell = await readFile(resolve(output, "index.html"), "utf8");
const manifest = JSON.parse(await readFile(resolve(output, ".vite/manifest.json"), "utf8"));
const virtualAsset = "\0landing-asset:";
const renderer = await createServer({
  configFile: false,
  mode: "production",
  root,
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  plugins: [{
    name: "landing-client-assets",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer || !source.startsWith(".") || !/\.(png|webp)$/.test(source)) return;
      const path = normalizePath(relative(root, resolve(dirname(importer), source)));
      const asset = manifest[path]?.file;
      if (!asset) throw new Error(`Landing asset missing from the client build: ${path}`);
      return virtualAsset + asset;
    },
    load(id) {
      if (!id.startsWith(virtualAsset)) return;
      return `export default ${JSON.stringify("/" + id.slice(virtualAsset.length))};`;
    },
  }],
});

try {
  const { default: LandingView, landingMetadata } = await renderer.ssrLoadModule("/src/views/LandingView.tsx");
  const { default: MarketingPageView, getMarketingMetadata } = await renderer.ssrLoadModule("/src/views/MarketingPageView.tsx");
  const { marketingPages } = await renderer.ssrLoadModule("/src/config/marketingPages.ts");
  const rootMarker = '<div id="root"></div>';
  const defaultHead = /<title>[^<]*<\/title>\s*<meta\s+name="description"\s+content="[^"]*"\s*\/?>/;
  if (!shell.includes(rootMarker) || !defaultHead.test(shell)) {
    throw new Error("Cannot locate the root or default metadata in the built Vite shell");
  }

  async function writePage(id, metadata, view) {
    const head = renderToStaticMarkup(createElement(
      Fragment,
      null,
      createElement("title", null, metadata.title),
      ...metadata.meta.map(({ tagName, attributes }) => createElement(tagName, attributes)),
      ...metadata.structuredData.map((entry) => createElement("script", {
        type: "application/ld+json",
        dangerouslySetInnerHTML: { __html: JSON.stringify(entry).replace(/</g, "\\u003c") },
      })),
    ));
    const markup = renderToString(view);
    await writeFile(resolve(output, id + ".html"), shell
      .replace(defaultHead, () => head)
      .replace(rootMarker, () => `<div id="root" data-prerendered="${id}">${markup}</div>`));
  }

  // Write marketing documents after Workbox so they stay outside the PWA precache.
  await writePage("landing", landingMetadata, createElement(LandingView, { prerendered: true }));
  for (const page of marketingPages) {
    await writePage(page.slug, getMarketingMetadata(page),
      createElement(MarketingPageView, { page, prerendered: true }));
  }
} finally {
  await renderer.close();
}
