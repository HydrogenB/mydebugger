/**
 * © 2026 MyDebugger Contributors – MIT License
 */
import {
  deriveName,
  loadDiagrams,
  newDiagram,
  pngSize,
  saveDiagrams,
  STORAGE_KEY,
  stripFences,
} from '../src/tools/mermaid-editor/lib';
import { isPrivateRoute } from '../src/lib/privateRoutes';

describe('Mermaid editor storage', () => {
  beforeEach(() => localStorage.clear());

  test('saves and loads diagrams, including Thai text', () => {
    const d = newDiagram('flowchart TD\n  A[มีแล้ว] --> B');
    expect(saveDiagrams([d])).toBe(true);
    expect(loadDiagrams()).toEqual([d]);
  });

  test('corrupt or foreign data loads as empty, bad fields are repaired', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(loadDiagrams()).toEqual([]);
    localStorage.setItem(STORAGE_KEY, JSON.stringify([{ id: 'x', code: 'pie', theme: 'evil' }, { nope: 1 }]));
    expect(loadDiagrams()).toEqual([
      { id: 'x', code: 'pie', name: 'Untitled diagram', customName: false, theme: 'default', updatedAt: 0 },
    ]);
  });

  test('reports failure when the browser refuses the write', () => {
    const full = { setItem: () => { throw new Error('QuotaExceededError'); } } as unknown as Storage;
    expect(saveDiagrams([newDiagram('pie')], full)).toBe(false);
  });
});

describe('Mermaid editor naming and paste', () => {
  test.each([
    ['gantt\n  title Release plan\n  dateFormat YYYY', 'Release plan'],
    ['---\ntitle: Theme inquiry\n---\nflowchart TD', 'Theme inquiry'],
    ['pie title Pets adopted\n "Dogs" : 1', 'Pets adopted'],
    ['%%{init: {}}%%\nflowchart TD\n%% Isolated Flow: Deeplink Payment\nA-->B', 'Isolated Flow: Deeplink Payment'],
    ['flowchart TD\n subgraph Deeplink_Flow ["Deeplink Payment Isolation"]\n end', 'Deeplink Payment Isolation'],
    ['flowchart TD\n A --> B', 'Untitled diagram'],
  ])('deriveName(%j) = %j', (code, name) => {
    expect(deriveName(code)).toBe(name);
  });

  test('custom name is kept as given', () => {
    expect(newDiagram('pie', 'Mine')).toMatchObject({ name: 'Mine', customName: true });
  });

  test('stripFences keeps only the fenced script', () => {
    expect(stripFences('Here you go:\n```mermaid\nflowchart TD\n  A-->B\n```\nDone')).toBe('flowchart TD\n  A-->B');
    expect(stripFences('flowchart TD\n  A-->B')).toBe('flowchart TD\n  A-->B');
  });
});

describe('Mermaid editor privacy', () => {
  test('editor route is excluded from analytics, other tools are not', () => {
    expect(isPrivateRoute('/mermaid-editor')).toBe(true);
    expect(isPrivateRoute('/mermaid-editor/x')).toBe(true);
    expect(isPrivateRoute('/mermaid-editorx')).toBe(false);
    expect(isPrivateRoute('/jwt')).toBe(false);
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
