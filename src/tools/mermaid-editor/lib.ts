/**
 * © 2026 MyDebugger Contributors – MIT License
 */
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';

export type MermaidTheme = 'default' | 'dark' | 'forest' | 'neutral';
export const THEMES: MermaidTheme[] = ['default', 'dark', 'forest', 'neutral'];

export interface EditorState {
  code: string;
  theme: MermaidTheme;
}

const HASH_PREFIX = '#lz:';

/** Encodes editor state into a URL hash so a diagram can be shared without a server. */
export const encodeState = (state: EditorState): string =>
  HASH_PREFIX + compressToEncodedURIComponent(JSON.stringify(state));

/** Decodes a URL hash; returns null for anything that is not a valid editor state. */
export const decodeState = (hash: string): EditorState | null => {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  try {
    const json = decompressFromEncodedURIComponent(hash.slice(HASH_PREFIX.length));
    const parsed = json ? JSON.parse(json) : null;
    if (!parsed || typeof parsed.code !== 'string') return null;
    return {
      code: parsed.code,
      theme: THEMES.includes(parsed.theme) ? parsed.theme : 'default',
    };
  } catch {
    return null;
  }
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
    C -->|Three| F[fa:fa-car Car]`,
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
