/**
 * © 2026 MyDebugger Contributors – MIT License
 */
import { decodeState, encodeState, pngSize } from '../src/tools/mermaid-editor/lib';

describe('Mermaid editor share link', () => {
  test('round-trips code and theme, including Thai text', () => {
    const state = { code: 'flowchart TD\n  A[มีแล้ว] --> B', theme: 'dark' as const };
    expect(decodeState(encodeState(state))).toEqual(state);
  });

  test('rejects foreign or corrupt hashes', () => {
    expect(decodeState('')).toBeNull();
    expect(decodeState('#pako:abc')).toBeNull();
    expect(decodeState('#lz:%%%not-valid')).toBeNull();
  });

  test('unknown theme falls back to default', () => {
    const hash = encodeState({ code: 'pie', theme: 'evil' as never });
    expect(decodeState(hash)?.theme).toBe('default');
  });
});

describe('Mermaid editor PNG size', () => {
  test('auto doubles the SVG size', () => {
    expect(pngSize(100, 50, 'auto', 1080)).toEqual({ width: 200, height: 100 });
  });
  test('width/height keep aspect ratio', () => {
    expect(pngSize(100, 50, 'width', 1000)).toEqual({ width: 1000, height: 500 });
    expect(pngSize(100, 50, 'height', 1000)).toEqual({ width: 2000, height: 1000 });
  });
});
