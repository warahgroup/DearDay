import { build } from 'vite';
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const OUT = 'src/assets/art';
mkdirSync(OUT, { recursive: true });
export async function load(entry) {
  await build({ configFile: false, logLevel: 'error', build: { lib: { entry, formats: ['es'], fileName: () => 'm.mjs' }, outDir: 'node_modules/.art', emptyOutDir: true } });
  return import(`${pathToFileURL(resolve('node_modules/.art/m.mjs'))}?${Date.now()}`);
}
export async function studio(...scripts) {
  const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'msedge' });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e.message)); page.on('console', (m) => console.log(m.text()));
  for (const s of ['art/painter.js', ...scripts]) await page.addScriptTag({ path: s });
  return { browser, page };
}
export const write = (path, dataUrl) => { const b = Buffer.from(dataUrl.split(',')[1], 'base64'); mkdirSync(resolve(path, '..'), { recursive: true }); writeFileSync(path, b); return b.length; };
/** Lays finished files out on one page so they can be judged by eye. */
export async function sheet(browser, out, items, { cell = 150, cols = 9, bg = '#efe6d3', height } = {}) {
  const p = await browser.newPage({ viewport: { width: cols * (cell + 8) + 24, height: 800 } });
  await p.setContent(`<body style="margin:12px;background:${bg};font:12px system-ui"><div style="display:grid;grid-template-columns:repeat(${cols},${cell}px);gap:8px">${items.map(([n, u]) => `<div style="text-align:center"><img style="width:${cell}px;height:${height ?? cell}px;object-fit:contain" src="${u}"><br>${n}</div>`).join('')}</div>`);
  await p.screenshot({ path: out, fullPage: true }); await p.close();
}
