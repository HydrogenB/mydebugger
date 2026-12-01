/**
 * © 2026 MyDebugger Contributors – MIT License
 *
 * GET /api/mermaid?code=<url-encoded Mermaid source>[&format=svg|png][&theme=default|dark|forest|neutral]
 * Renders a Mermaid diagram to an image so an AI assistant can show it inline: ![diagram](...).
 * Stateless: nothing is stored or logged by this function. The diagram travels in the URL, so anyone
 * holding the URL (and the chat app that fetches it) can see it.
 */
// Must run before @sparticuz/chromium is imported (it reads the runtime variable at import time).
import './_lambdaEnv.js';
import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { errorSvg, normalizeQuadrantPoints, parseRequest } from './_mermaidShared.js';

const here = path.dirname(fileURLToPath(import.meta.url));

let browserPromise = null;
let mermaidSource = null;
let thaiFontCss = null;

// Thai glyphs come from an embedded web font: fontconfig on Vercel does not see fonts added at runtime,
// so a page-level @font-face is the only placement that works everywhere. Latin uses Chromium's own fonts.
const fontCss = async () => {
  thaiFontCss ??= `@font-face{font-family:"Noto Sans Thai";font-weight:100 900;src:url(data:font/ttf;base64,${
    (await readFile(path.join(here, '_fonts', 'NotoSansThai.ttf'))).toString('base64')}) format("truetype");}`;
  return thaiFontCss;
};
const FONT_STACK = '"Noto Sans Thai", "Open Sans", Arial, sans-serif';

const launch = async () => {
  if (process.platform === 'linux') {
    return puppeteer.launch({
      args: chromium.args,
      defaultViewport: { width: 1200, height: 800, deviceScaleFactor: 2 },
      executablePath: await chromium.executablePath(),
      headless: true,
    });
  }
  // Local development (macOS/Windows): use an installed Chrome.
  return puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true, defaultViewport: { width: 1200, height: 800, deviceScaleFactor: 2 } });
};

// Warm invocations reuse one browser; a crashed browser is replaced.
const getBrowser = async () => {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b && b.connected) return b;
  }
  browserPromise = launch();
  return browserPromise;
};

/** Renders with the same policy as the editor; labels as plain SVG text so any image viewer shows them. */
export const render = async ({ code, format, theme }) => {
  // A literal new URL(..., import.meta.url) lets Vercel's file tracing bundle this file with the function.
  mermaidSource ??= await readFile(new URL('../node_modules/mermaid/dist/mermaid.min.js', import.meta.url), 'utf8');
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setJavaScriptEnabled(true);
    const css = await fontCss();
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body style="margin:0;background:transparent"></body></html>`);
    // Text is measured during layout, so the font must be ready before Mermaid runs.
    await page.evaluate(() => document.fonts.load('16px "Noto Sans Thai"', 'ทดสอบ'));
    await page.addScriptTag({ content: mermaidSource });
    const svg = await page.evaluate(async (src, th, stack) => {
      window.mermaid.initialize({
        startOnLoad: false,
        theme: th,
        securityLevel: 'strict',
        maxTextSize: 50000,
        maxEdges: 500,
        htmlLabels: false,
        flowchart: { htmlLabels: false },
        fontFamily: stack,
      });
      await window.mermaid.parse(src);
      const out = await window.mermaid.render('diagram', src);
      return out.svg;
    }, normalizeQuadrantPoints(code), theme, FONT_STACK);
    if (format === 'svg') return { type: 'image/svg+xml; charset=utf-8', body: svg };
    await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body style="margin:0;display:inline-block;background:${theme === 'dark' ? '#333' : '#fff'}">${svg}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => {
      const el = document.querySelector('svg');
      const vb = el.viewBox.baseVal;
      el.setAttribute('width', String(vb.width));
      el.setAttribute('height', String(vb.height));
      el.style.maxWidth = 'none';
    });
    const el = await page.$('body');
    const png = await el.screenshot({ type: 'png' });
    return { type: 'image/png', body: Buffer.from(png) };
  } finally {
    await page.close().catch(() => {});
  }
};

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  // The SVG is served as a document too (opened directly): forbid scripts and outside loads.
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Origin', '*');
  const parsed = parseRequest(req.url);
  if (parsed.error) {
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).send(errorSvg(parsed.error));
  }
  try {
    const out = await render(parsed);
    res.setHeader('Content-Type', out.type);
    // The URL fully determines the image.
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).send(out.body);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(422).send(errorSvg(message));
  }
}
