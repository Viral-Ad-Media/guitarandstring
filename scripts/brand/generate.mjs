/**
 * Regenerates the favicon, app icons and default share image from the sources in this folder.
 * Not part of the build: run it after changing a source, then commit the outputs.
 *
 *   npx -y playwright@latest install chromium   # once, if Playwright isn't installed
 *   node scripts/brand/generate.mjs
 *
 * Outputs
 *   src/app/favicon.ico            16/32/48 px, from favicon.svg (legacy browsers, /favicon.ico requests)
 *   src/app/icon.svg               favicon.svg as-is (modern browsers' tab icon)
 *   src/app/apple-icon.png         180 px, from icon-maskable.svg (iOS rounds the corners itself)
 *   public/icons/icon-192.png      PWA icons, from icon.svg
 *   public/icons/icon-512.png
 *   public/icons/maskable-512.png  PWA maskable icon, from icon-maskable.svg
 *   public/og-default.png          1200x630 share image, from og.html (needs network for Google Fonts)
 */
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
// CommonJS require also finds a globally installed Playwright (NODE_PATH), which import() does not.
const { chromium } = createRequire(import.meta.url)("playwright");

const browser = await chromium.launch();
const page = await browser.newPage();

async function svgToPng(svgFile, size) {
  const svg = await readFile(join(here, svgFile), "utf8");
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/** An ICO whose entries are PNGs (supported by every browser since IE Vista-era). */
function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.data)]);
}

await mkdir(join(root, "public/icons"), { recursive: true });

const favs = [];
for (const size of [16, 32, 48]) favs.push({ size, data: await svgToPng("favicon.svg", size) });
await writeFile(join(root, "src/app/favicon.ico"), ico(favs));
await copyFile(join(here, "favicon.svg"), join(root, "src/app/icon.svg"));
await writeFile(join(root, "src/app/apple-icon.png"), await svgToPng("icon-maskable.svg", 180));
await writeFile(join(root, "public/icons/icon-192.png"), await svgToPng("icon.svg", 192));
await writeFile(join(root, "public/icons/icon-512.png"), await svgToPng("icon.svg", 512));
await writeFile(join(root, "public/icons/maskable-512.png"), await svgToPng("icon-maskable.svg", 512));

await page.setViewportSize({ width: 1200, height: 630 });
await page.goto(`file://${join(here, "og.html")}`, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, "public/og-default.png"), clip: { x: 0, y: 0, width: 1200, height: 630 } });

await browser.close();
console.log("Brand assets written.");
