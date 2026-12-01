/**
 * © 2026 MyDebugger Contributors – MIT License
 * Request parsing and error images for /api/mermaid (kept apart so tests need no browser).
 */
export const MAX_CODE = 50000;
const THEMES = ['default', 'dark', 'forest', 'neutral'];

/** Validates query input; returns { code, format, theme } or { error, format }. */
export const parseRequest = (url) => {
  const { search, searchParams: params } = new URL(url, 'http://localhost');
  const format = params.get('format') === 'png' ? 'png' : 'svg';
  const theme = THEMES.includes(params.get('theme')) ? params.get('theme') : 'default';
  // Decode like the editor link: strict (damaged %-escapes are an error) and "+" stays "+".
  const raw = search.slice(1).split('&').find((p) => p.startsWith('code='));
  let code;
  try {
    code = decodeURIComponent((raw || '').slice('code='.length)).replace(/^\uFEFF/, '');
  } catch {
    return { error: 'The code parameter has damaged %-encoding.', format };
  }
  if (!code.trim()) return { error: 'Add ?code= with a URL-encoded Mermaid diagram.', format };
  if (code.length > MAX_CODE) return { error: `Diagram is ${code.length} characters; the limit is ${MAX_CODE}.`, format };
  return { code, format, theme };
};

const escapeXml = (s) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

/** An image that says what went wrong, so a broken diagram shows a reason inside the chat. */
export const errorSvg = (message) => {
  const lines = String(message).split('\n').slice(0, 6).map((l) => l.slice(0, 90));
  const h = 40 + lines.length * 18;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${h}" viewBox="0 0 640 ${h}">`
    + `<rect width="640" height="${h}" rx="8" fill="#fef2f2" stroke="#fca5a5"/>`
    + '<text x="16" y="26" font-family="monospace" font-size="14" font-weight="bold" fill="#b91c1c">Mermaid error</text>'
    + lines.map((l, i) => `<text x="16" y="${48 + i * 18}" font-family="monospace" font-size="12" fill="#7f1d1d">${escapeXml(l)}</text>`).join('')
    + '</svg>';
};

/**
 * Mermaid's quadrantChart lexer (11.x and 12.x) accepts point coordinates only as 0, 1 or 0.ddd and
 * rejects equal values written as 1.0, .5, 0. or 00.5. For rendering, rewrite such in-range values to
 * the accepted form; out-of-range values are left alone so Mermaid still reports them.
 */
export const normalizeQuadrantPoints = (src) => {
  if (!/^\s*(?:%%[^\n]*\n\s*)*quadrantChart\b/.test(src)) return src;
  const fix = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= 1 ? String(n) : v;
  };
  return src.replace(/(:\s*\[\s*)([\d.]+)(\s*,\s*)([\d.]+)(\s*\])/g, (m, a, x, b, y, c) => `${a}${fix(x)}${b}${fix(y)}${c}`);
};
