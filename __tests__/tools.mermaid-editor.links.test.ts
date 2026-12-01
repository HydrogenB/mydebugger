/**
 * © 2026 MyDebugger Contributors – MIT License
 */
import { aiInstructions, editorLink, imageLink, readLinkHash } from '../src/tools/mermaid-editor/lib';
import { errorSvg, MAX_CODE, normalizeQuadrantPoints, parseRequest } from '../api/_mermaidShared';

describe('quadrant point normalisation (works around Mermaid lexer)', () => {
  test('equal in-range values are rewritten to the accepted 0 / 1 / 0.ddd form', () => {
    const src = 'quadrantChart\n title T\n A: [1.0, 1.00]\n B: [.5, 0.]\n C: [00.5, 0.25]';
    expect(normalizeQuadrantPoints(src)).toBe('quadrantChart\n title T\n A: [1, 1]\n B: [0.5, 0]\n C: [0.5, 0.25]');
  });

  test('out-of-range values and other diagram types are left alone', () => {
    expect(normalizeQuadrantPoints('quadrantChart\n A: [1.5, 10.0]')).toBe('quadrantChart\n A: [1.5, 10.0]');
    expect(normalizeQuadrantPoints('flowchart LR\n A: [1.0, 1.0]')).toBe('flowchart LR\n A: [1.0, 1.0]');
    expect(normalizeQuadrantPoints('%% note\nquadrantChart\n A: [1.0, 0.5]')).toBe('%% note\nquadrantChart\n A: [1, 0.5]');
  });
});

const ORIGIN = 'https://mydebugger.vercel.app';
const TRICKY = 'flowchart LR\n  %% a & b + c # d 100%\n  A["มีแล้ว?"] -->|ใช่| B';

describe('editor links', () => {
  test('round-trip any source through #code=, including Thai and reserved characters', () => {
    const link = editorLink(ORIGIN, TRICKY, 'Payment & refund');
    expect(link.startsWith(`${ORIGIN}/mermaid-editor#code=`)).toBe(true);
    expect(readLinkHash(new URL(link).hash)).toEqual({ code: TRICKY, name: 'Payment & refund' });
  });

  test('fenced code from an AI is unwrapped; empty or foreign hashes are ignored', () => {
    expect(readLinkHash(`#code=${encodeURIComponent('```mermaid\npie\n  "a": 1\n```')}`)).toEqual({ code: 'pie\n  "a": 1' });
    expect(readLinkHash('#code=')).toBeNull();
    expect(readLinkHash('#lz:abc')).toBeNull();
    expect(readLinkHash('')).toBeNull();
    expect(readLinkHash('#code=%E0%A4%A')).toBeNull(); // malformed percent-encoding
    expect(readLinkHash('#code=%E0%A4')).toBeNull(); // truncated UTF-8 sequence
  });

  test('a literal + written by an AI stays a plus sign', () => {
    expect(readLinkHash('#code=flowchart%20LR%0A%20A[C++]%20-->%20B')).toEqual({ code: 'flowchart LR\n A[C++] --> B' });
  });

  test('image link encodes the same source and only adds a theme when not default', () => {
    const url = new URL(imageLink(ORIGIN, TRICKY, 'png', 'dark'));
    expect(url.pathname).toBe('/api/mermaid');
    expect(url.searchParams.get('code')).toBe(TRICKY);
    expect(url.searchParams.get('format')).toBe('png');
    expect(url.searchParams.get('theme')).toBe('dark');
    expect(imageLink(ORIGIN, 'pie', 'svg')).not.toContain('theme=');
  });

  test('AI instructions point at this site', () => {
    const text = aiInstructions(ORIGIN);
    expect(text).toContain(`${ORIGIN}/api/mermaid?code=<CODE>&format=png`);
    expect(text).toContain(`${ORIGIN}/mermaid-editor#code=<CODE>`);
  });
});

describe('/api/mermaid request handling', () => {
  test('decodes code, defaults format/theme, rejects unknown values', () => {
    const r = parseRequest(`/api/mermaid?code=${encodeURIComponent(TRICKY)}&format=gif&theme=evil`);
    expect(r).toEqual({ code: TRICKY, format: 'svg', theme: 'default' });
    expect(parseRequest('/api/mermaid?code=pie&format=png&theme=forest')).toEqual({ code: 'pie', format: 'png', theme: 'forest' });
  });

  test('"+" stays a plus and damaged encoding is an error, same as the editor link', () => {
    expect(parseRequest('/api/mermaid?code=flowchart%20LR%0A%20A[C++]-->B').code).toBe('flowchart LR\n A[C++]-->B');
    expect(parseRequest('/api/mermaid?code=%E0%A4').error).toMatch(/damaged/);
  });

  test('empty and oversized input become errors before any rendering', () => {
    expect(parseRequest('/api/mermaid').error).toMatch(/code=/);
    expect(parseRequest('/api/mermaid?code=%20%0A').error).toBeTruthy();
    expect(parseRequest(`/api/mermaid?code=${'a'.repeat(MAX_CODE + 1)}`).error).toMatch(/limit/);
  });

  test('error image escapes the message', () => {
    const svg = errorSvg('bad <script>alert(1)</script> & "x"');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg.startsWith('<svg')).toBe(true);
  });
});
