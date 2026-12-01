/**
 * © 2026 MyDebugger Contributors – MIT License
 */

export type MermaidTheme = 'default' | 'dark' | 'forest' | 'neutral';
export const THEMES: MermaidTheme[] = ['default', 'dark', 'forest', 'neutral'];

export interface Diagram {
  id: string;
  name: string;
  /** true once the user renamed it; until then the name follows the code. */
  customName: boolean;
  code: string;
  theme: MermaidTheme;
  updatedAt: number;
}

// shortcut: localStorage caps at ~5 MB per origin; move to IndexedDB if people keep hundreds of large diagrams.
export const STORAGE_KEY = 'mydebugger.mermaid-editor.v1';

const browserStorage = (): Storage | undefined => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

/** Reads saved diagrams; anything unreadable is treated as "nothing saved" rather than crashing. */
export const loadDiagrams = (storage = browserStorage()): Diagram[] => {
  try {
    const parsed = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d) => d && typeof d.id === 'string' && typeof d.code === 'string')
      .map((d) => ({
        id: d.id,
        code: d.code,
        name: typeof d.name === 'string' ? d.name : deriveName(d.code),
        customName: Boolean(d.customName),
        theme: THEMES.includes(d.theme) ? d.theme : 'default',
        updatedAt: Number(d.updatedAt) || 0,
      }));
  } catch {
    return [];
  }
};

/** Returns false when the browser refuses the write (quota full, storage blocked). */
export const saveDiagrams = (list: Diagram[], storage = browserStorage()): boolean => {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
};

const quotedLabel = (s: string) => s.trim().replace(/^\[?\s*["']?|["']?\s*\]?$/g, '').trim();

/** Best-effort name from the script: a title, then a %% comment, then the first subgraph label. */
export const deriveName = (code: string): string => {
  const title = code.match(/^\s*(?:pie\s+)?title\s*:?\s*(.+)$/m);
  if (title) return title[1].trim();
  const comment = code.match(/^\s*%%(?!\{)\s*(.+)$/m);
  if (comment) return comment[1].trim();
  const subgraph = code.match(/^\s*subgraph\s+\S+\s*(\[.+\])/m) ?? code.match(/^\s*subgraph\s+(.+)$/m);
  if (subgraph) return quotedLabel(subgraph[1]);
  return 'Untitled diagram';
};

export const newDiagram = (code = '', name?: string): Diagram => ({
  id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  name: name ?? deriveName(code),
  customName: Boolean(name),
  code,
  theme: 'default',
  updatedAt: Date.now(),
});

/** AI tools often wrap the script in a ```mermaid fence; keep only what is inside. */
export const stripFences = (text: string): string => {
  const m = text.match(/```\s*(?:mermaid)?[^\n]*\n([\s\S]*?)```/);
  return m ? m[1].replace(/\s+$/, '') : text;
};

export type PngSizeMode = 'auto' | 'width' | 'height';

/** Output PNG size: auto keeps the SVG's own size (x2 for sharpness), else scale to fit the given side. */
export const pngSize = (
  svgW: number,
  svgH: number,
  mode: PngSizeMode,
  value: number,
): { width: number; height: number } => {
  if (mode === 'width' && value > 0) return { width: value, height: Math.round((svgH * value) / svgW) };
  if (mode === 'height' && value > 0) return { width: Math.round((svgW * value) / svgH), height: value };
  return { width: Math.round(svgW * 2), height: Math.round(svgH * 2) };
};

export const SAMPLES: Record<string, string> = {
  Flowchart: `flowchart TD
    A[Christmas] -->|Get money| B(Go shopping)
    B --> C{Let me think}
    C -->|One| D[Laptop]
    C -->|Two| E[iPhone]
    C -->|Three| F[Car]`,
  Sequence: `sequenceDiagram
    Alice->>+John: Hello John, how are you?
    Alice->>+John: John, can you hear me?
    John-->>-Alice: Hi Alice, I can hear you!
    John-->>-Alice: I feel great!`,
  Class: `classDiagram
    Animal <|-- Duck
    Animal <|-- Fish
    Animal : +int age
    Animal : +String gender
    Animal: +isMammal()
    class Duck{
      +String beakColor
      +swim()
    }
    class Fish{
      -int sizeInFeet
      -canEat()
    }`,
  State: `stateDiagram-v2
    [*] --> Still
    Still --> [*]
    Still --> Moving
    Moving --> Still
    Moving --> Crash
    Crash --> [*]`,
  ER: `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE-ITEM : contains
    CUSTOMER }|..|{ DELIVERY-ADDRESS : uses`,
  Gantt: `gantt
    title A Gantt Diagram
    dateFormat YYYY-MM-DD
    section Section
    A task          :a1, 2026-01-01, 30d
    Another task    :after a1, 20d
    section Another
    Task in Another :2026-01-12, 12d
    another task    :24d`,
  Pie: `pie title Pets adopted by volunteers
    "Dogs" : 386
    "Cats" : 85
    "Rats" : 15`,
  Mindmap: `mindmap
  root((mindmap))
    Origins
      Long history
      Popularisation
    Research
      On effectiveness
      On Automatic creation
    Tools
      Pen and paper
      Mermaid`,
};
