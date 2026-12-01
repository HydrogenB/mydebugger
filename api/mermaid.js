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
import { errorSvg, parseRequest } from './_mermaidShared.js';

const here = path.dirname(fileURLToPath(import.meta.url));

let browserPromise = null;
let mermaidSource = null;

const launch = async () => {
  if (process.platform === 'linux') {
    await chromium.font(path.join(here, '_fonts', 'NotoSans.ttf'));
    await chromium.font(path.join(here, '_fonts', 'NotoSansThai.ttf'));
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
    await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:transparent"></body></html>');
    await page.addScriptTag({ content: mermaidSource });
    const svg = await page.evaluate(async (src, th) => {
      window.mermaid.initialize({
        startOnLoad: false,
        theme: th,
        securityLevel: 'strict',
        maxTextSize: 50000,
        maxEdges: 500,
        htmlLabels: false,
        flowchart: { htmlLabels: false },
        fontFamily: '"Noto Sans", "Noto Sans Thai", sans-serif',
      });
      await window.mermaid.parse(src);
      const out = await window.mermaid.render('diagram', src);
      return out.svg;
    }, code, theme);
    if (format === 'svg') return { type: 'image/svg+xml; charset=utf-8', body: svg };
    await page.setContent(`<!doctype html><html><body style="margin:0;display:inline-block;background:${theme === 'dark' ? '#333' : '#fff'}">${svg}</body></html>`);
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
