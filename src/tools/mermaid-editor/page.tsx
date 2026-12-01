/**
 * © 2026 MyDebugger Contributors – MIT License
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import mermaid from 'mermaid';
import { saveAs } from 'file-saver';
import clsx from 'clsx';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileUp,
  Grid3x3,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Trash2,
  Workflow,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Diagram,
  deriveName,
  loadDiagrams,
  MermaidTheme,
  newDiagram,
  pngSize,
  PngSizeMode,
  SAMPLES,
  saveDiagrams,
  stripFences,
  THEMES,
} from './lib';

interface View {
  x: number;
  y: number;
  s: number;
}
type SaveState = 'saved' | 'saving' | 'failed';

const clampScale = (s: number) => Math.min(20, Math.max(0.05, s));
const mostRecent = (list: Diagram[]) => list.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a));
const timeLabel = (t: number) =>
  new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const btn =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 shadow-sm transition hover:border-zinc-300 hover:bg-zinc-50 disabled:pointer-events-none disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700';
const primaryBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-pink-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-pink-500';
const iconBtn =
  'inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white';
const pill =
  'flex items-center gap-0.5 rounded-xl border border-zinc-200/80 bg-white/85 p-1 shadow-lg shadow-zinc-900/5 backdrop-blur dark:border-zinc-700/80 dark:bg-zinc-900/85';
const fieldCls =
  'rounded-lg border border-zinc-200 bg-white py-1.5 text-sm shadow-sm focus:border-pink-500 focus:ring-pink-500 dark:border-zinc-700 dark:bg-zinc-800';

const initDiagrams = () => {
  const saved = loadDiagrams();
  return saved.length ? saved : [newDiagram(SAMPLES.Flowchart)];
};

export default function MermaidEditorPage() {
  const [diagrams, setDiagrams] = useState<Diagram[]>(initDiagrams);
  const [activeId, setActiveId] = useState(() => mostRecent(diagrams).id);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, s: 1 });
  const [showPanels, setShowPanels] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pngMode, setPngMode] = useState<PngSizeMode>('auto');
  const [pngValue, setPngValue] = useState(1080);
  const [toast, setToast] = useState('');

  const active = diagrams.find((d) => d.id === activeId) ?? diagrams[0];
  const { code, theme } = active;
  const sorted = useMemo(() => [...diagrams].sort((a, b) => b.updatedAt - a.updatedAt), [diagrams]);

  const rootRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const svgHostRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const needsFit = useRef(true);
  const latest = useRef(diagrams);
  latest.current = diagrams;
  const firstSave = useRef(true);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  };

  // ---- persistence: auto-save to this browser only --------------------------------------
  // shortcut: two open tabs overwrite each other's list (last write wins); add a 'storage' listener if that bites.
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return undefined;
    }
    setSaveState('saving');
    const t = window.setTimeout(() => setSaveState(saveDiagrams(diagrams) ? 'saved' : 'failed'), 400);
    return () => window.clearTimeout(t);
  }, [diagrams]);

  // Flush the pending debounce when the tab closes or the user navigates away.
  useEffect(() => {
    const flush = () => saveDiagrams(latest.current);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const updateActive = (patch: Partial<Diagram>) =>
    setDiagrams((list) =>
      list.map((d) => {
        if (d.id !== activeId) return d;
        const next = { ...d, ...patch, updatedAt: Date.now() };
        return next.customName ? next : { ...next, name: deriveName(next.code) };
      }),
    );
  const setCode = (value: string) => updateActive({ code: value });

  const select = (id: string) => {
    if (id === activeId) return;
    needsFit.current = true;
    setActiveId(id);
  };

  const create = (initialCode = '', name?: string) => {
    const d = newDiagram(stripFences(initialCode), name);
    setDiagrams((list) => [...list, d]);
    needsFit.current = true;
    setActiveId(d.id);
    window.setTimeout(() => editorRef.current?.focus(), 0);
  };

  const remove = (d: Diagram) => {
    if (!window.confirm(`Delete "${d.name}"? This cannot be undone.`)) return;
    const rest = diagrams.filter((x) => x.id !== d.id);
    const next = rest.length ? rest : [newDiagram()];
    setDiagrams(next);
    if (d.id === activeId) {
      needsFit.current = true;
      setActiveId(mostRecent(next).id);
    }
  };

  const rename = (name: string) => updateActive({ name, customName: true });

  // ---- page chrome ------------------------------------------------------------------------
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  // ---- render ------------------------------------------------------------------------------
  useEffect(() => {
    if (!code.trim()) {
      setSvg('');
      setError(null);
      return undefined;
    }
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        mermaid.initialize({ startOnLoad: false, theme, securityLevel: 'strict' });
        await mermaid.parse(code);
        const { svg: out } = await mermaid.render(`mmd-${Date.now()}`, code);
        if (!cancelled) {
          setSvg(out);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [code, theme]);

  const svgEl = () => svgHostRef.current?.querySelector('svg') ?? null;

  const fit = useCallback(() => {
    const el = svgEl();
    const box = previewRef.current?.getBoundingClientRect();
    if (!el || !box) return;
    const { width: w, height: h } = el.viewBox.baseVal;
    if (!w || !h) return;
    const s = clampScale(Math.min(box.width / w, box.height / h) * 0.9);
    setView({ s, x: (box.width - w * s) / 2, y: (box.height - h * s) / 2 });
  }, []);

  // Mermaid emits width="100%" + max-width; pin the SVG to its natural size so pan/zoom/export are exact.
  useLayoutEffect(() => {
    const el = svgEl();
    if (!el) return;
    const { width: w, height: h } = el.viewBox.baseVal;
    el.setAttribute('width', String(w));
    el.setAttribute('height', String(h));
    el.style.maxWidth = 'none';
    if (needsFit.current) {
      needsFit.current = false;
      fit();
    }
  }, [svg, fit]);

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const s = clampScale(v.s * factor);
      return { s, x: px - ((px - v.x) * s) / v.s, y: py - ((py - v.y) * s) / v.s };
    });
  }, []);

  const zoomCenter = (factor: number) => {
    const box = previewRef.current?.getBoundingClientRect();
    if (box) zoomAt(factor, box.width / 2, box.height / 2);
  };

  // Wheel needs a non-passive listener to stop the browser from scrolling.
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, x: view.x, y: view.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) setView((v) => ({ ...v, x: d.x + e.clientX - d.px, y: d.y + e.clientY - d.py }));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current?.requestFullscreen?.();
  };

  // ---- export ------------------------------------------------------------------------------
  const svgString = () => {
    const el = svgEl();
    return el ? new XMLSerializer().serializeToString(el) : '';
  };

  /** Draws an SVG document (string) onto a canvas at the chosen PNG size. */
  const rasterize = async (svgText: string): Promise<Blob> => {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml').documentElement as unknown as SVGSVGElement;
    const { width: w, height: h } = doc.viewBox?.baseVal ?? { width: 0, height: 0 };
    if (!w || !h) throw new Error('Could not read the diagram for export');
    doc.setAttribute('width', String(w));
    doc.setAttribute('height', String(h));
    doc.style.maxWidth = 'none';
    const size = pngSize(w, h, pngMode, pngValue);
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(doc))}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported');
    ctx.fillStyle = theme === 'dark' ? '#333333' : '#ffffff';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(img, 0, 0, size.width, size.height);
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
    });
  };

  const toPng = async (): Promise<Blob> => {
    if (!svgEl()) throw new Error('Nothing to export');
    try {
      return await rasterize(svgString());
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'SecurityError')) throw e;
      // Safari taints a canvas that drew an SVG containing <foreignObject> (Mermaid's HTML labels).
      // Redraw from a pure-SVG render of the same diagram, then restore the live config.
      mermaid.initialize({ startOnLoad: false, theme, securityLevel: 'strict', htmlLabels: false, flowchart: { htmlLabels: false } });
      try {
        const { svg: plain } = await mermaid.render(`mmd-export-${Date.now()}`, code);
        return await rasterize(plain);
      } finally {
        mermaid.initialize({ startOnLoad: false, theme, securityLevel: 'strict' });
      }
    }
  };

  const fileBase = active.name.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'diagram';

  const run = (label: string, fn: () => Promise<unknown> | unknown) => async () => {
    try {
      await fn();
      notify(label);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Action failed');
    }
  };

  const actions = {
    png: run('PNG downloaded', async () => saveAs(await toPng(), `${fileBase}.png`)),
    svg: run('SVG downloaded', () =>
      saveAs(new Blob([svgString()], { type: 'image/svg+xml' }), `${fileBase}.svg`),
    ),
    mmd: run('MMD downloaded', () =>
      saveAs(new Blob([code], { type: 'text/plain;charset=utf-8' }), `${fileBase}.mmd`),
    ),
    copyImage: run('Image copied', () => {
      const unsupported = new Error('The browser blocked copying the image. Use the PNG download instead.');
      if (typeof ClipboardItem === 'undefined' || ClipboardItem.supports?.('image/png') === false) {
        throw unsupported;
      }
      // Passing the promise keeps Safari's user-gesture requirement satisfied.
      return navigator.clipboard
        .write([new ClipboardItem({ 'image/png': toPng() })])
        .catch((e: unknown) => {
          throw e instanceof DOMException && e.name === 'NotAllowedError' ? unsupported : e;
        });
    }),
    copyMarkdown: run('Markdown copied', () =>
      navigator.clipboard.writeText(`\`\`\`mermaid\n${code}\n\`\`\``),
    ),
    pasteNew: run('Pasted as a new diagram', async () => {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) throw new Error('Clipboard is empty');
      create(text);
    }),
  };

  const openFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) create(await file.text(), file.name.replace(/\.[^.]+$/, ''));
  };

  const onEditorKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    if (e.key === 'Escape') t.blur(); // keyboard escape hatch since Tab is captured
    if (e.key !== 'Tab' || e.shiftKey) return;
    e.preventDefault();
    t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end');
    setCode(t.value);
  };

  // Pasting a ```mermaid fenced block (as Rovo/ChatGPT give it) drops the fence.
  const onEditorPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData('text');
    const inner = stripFences(text);
    if (inner === text) return;
    e.preventDefault();
    const t = e.currentTarget;
    t.setRangeText(inner, t.selectionStart, t.selectionEnd, 'end');
    setCode(t.value);
  };

  const lineCount = code.split('\n').length;
  const hasDiagram = Boolean(svg);

  const saveBadge = {
    saved: { icon: <Check className="h-3.5 w-3.5" />, text: 'Saved', cls: 'text-emerald-600 dark:text-emerald-400' },
    saving: { icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />, text: 'Saving…', cls: 'text-zinc-500' },
    failed: { icon: <AlertTriangle className="h-3.5 w-3.5" />, text: 'Not saved: browser storage full or blocked', cls: 'text-red-600 dark:text-red-400' },
  }[saveState];

  const sampleSelect = (
    <select
      aria-label="New diagram from sample"
      value=""
      onChange={(e) => e.target.value && create(SAMPLES[e.target.value])}
      className={clsx(fieldCls, 'w-full text-zinc-600 dark:text-zinc-300')}
    >
      <option value="">New from sample…</option>
      {Object.keys(SAMPLES).map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </select>
  );

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 flex flex-col bg-zinc-100 text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100"
    >
      {/* ---------- top bar ---------- */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-zinc-200 bg-white px-3 dark:border-zinc-800 dark:bg-zinc-900">
        <Link to="/" className={iconBtn} aria-label="Back to MyDebugger" title="Back to MyDebugger">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="flex items-center gap-2 pr-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-sm">
            <Workflow className="h-4 w-4" />
          </span>
          <span className="hidden whitespace-nowrap text-sm font-semibold lg:inline">Mermaid Editor</span>
        </div>
        <span className="hidden h-6 w-px bg-zinc-200 dark:bg-zinc-700 lg:block" />
        <input
          aria-label="Diagram name"
          value={active.name}
          onChange={(e) => rename(e.target.value)}
          onBlur={() => !active.name.trim() && updateActive({ customName: false })}
          className="min-w-0 max-w-md flex-1 truncate rounded-md border-0 bg-transparent px-2 py-1 text-sm font-medium hover:bg-zinc-100 focus:bg-white focus:ring-2 focus:ring-pink-500 dark:hover:bg-zinc-800 dark:focus:bg-zinc-800"
        />
        <span
          role="status"
          title={saveBadge.text}
          className={clsx('hidden items-center gap-1 whitespace-nowrap text-xs font-medium sm:flex', saveBadge.cls)}
        >
          {saveBadge.icon}
          <span className="hidden xl:inline">{saveBadge.text}</span>
        </span>
        <div className="flex-1" />
        <select
          aria-label="Open diagram"
          value={active.id}
          onChange={(e) => select(e.target.value)}
          className={clsx(fieldCls, 'max-w-[8rem] md:hidden')}
        >
          {sorted.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <button type="button" className={clsx(iconBtn, 'md:hidden')} onClick={() => create()} aria-label="New diagram">
          <Plus className="h-4 w-4" />
        </button>
        <select
          aria-label="Diagram theme"
          value={theme}
          onChange={(e) => updateActive({ theme: e.target.value as MermaidTheme })}
          className={clsx(fieldCls, 'capitalize')}
        >
          {THEMES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {showPanels && (
          <>
            {/* ---------- diagram list ---------- */}
            <nav
              aria-label="Saved diagrams"
              className="hidden w-60 shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 md:flex"
            >
              <div className="flex flex-col gap-2 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className={primaryBtn} onClick={() => create()}>
                    <Plus className="h-4 w-4" /> New
                  </button>
                  <button type="button" className={btn} onClick={actions.pasteNew} title="Create a diagram from the clipboard">
                    <ClipboardPaste className="h-4 w-4" /> Paste
                  </button>
                </div>
                {sampleSelect}
              </div>
              <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
                {sorted.map((d) => (
                  <li key={d.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => select(d.id)}
                      aria-current={d.id === active.id ? 'true' : undefined}
                      className={clsx(
                        'w-full rounded-lg py-2 pl-3 pr-9 text-left transition',
                        d.id === active.id
                          ? 'bg-pink-50 text-pink-900 ring-1 ring-inset ring-pink-200 dark:bg-pink-500/10 dark:text-pink-100 dark:ring-pink-500/30'
                          : 'hover:bg-zinc-100 dark:hover:bg-zinc-800',
                      )}
                    >
                      <span className="block truncate text-sm font-medium">{d.name}</span>
                      <span className="block text-xs text-zinc-500">{timeLabel(d.updatedAt)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(d)}
                      aria-label={`Delete ${d.name}`}
                      title="Delete"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-red-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="flex items-center gap-1.5 border-t border-zinc-200 px-3 py-2.5 text-xs text-zinc-500 dark:border-zinc-800">
                <Lock className="h-3.5 w-3.5 shrink-0" /> Saved only in this browser. Nothing is uploaded.
              </p>
            </nav>

            {/* ---------- editor + export ---------- */}
            <section className="flex h-1/2 min-h-0 w-full flex-col border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 md:h-auto md:w-[34%] md:min-w-[320px] md:border-b-0 md:border-r">
              <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2 text-xs text-zinc-500 dark:border-zinc-800">
                <span className="font-semibold uppercase tracking-wide">Script</span>
                <span>{lineCount} lines</span>
              </div>
              <div className="flex min-h-0 flex-1 font-mono text-[13px] leading-6">
                <div
                  ref={gutterRef}
                  aria-hidden
                  className="select-none overflow-hidden border-r border-zinc-100 bg-zinc-50 px-2 pb-8 pt-2 text-right text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-600"
                >
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <textarea
                  ref={editorRef}
                  aria-label="Mermaid code"
                  placeholder="Paste a Mermaid script here…"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={onEditorKey}
                  onPaste={onEditorPaste}
                  onScroll={(e) => {
                    if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                  }}
                  wrap="off"
                  spellCheck={false}
                  className="flex-1 resize-none overflow-auto whitespace-pre border-0 bg-transparent p-2 font-mono text-[13px] leading-6 outline-none placeholder:text-zinc-400 focus:ring-0"
                />
              </div>

              {error && (
                <pre
                  role="alert"
                  className="max-h-32 shrink-0 overflow-auto whitespace-pre-wrap border-t border-red-200 bg-red-50 px-3 py-2 font-mono text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                >
                  {error}
                </pre>
              )}

              <div className="shrink-0 space-y-2.5 border-t border-zinc-200 p-3 dark:border-zinc-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">PNG size</span>
                  <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800" role="group" aria-label="PNG size mode">
                    {(['auto', 'width', 'height'] as PngSizeMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={pngMode === m}
                        onClick={() => setPngMode(m)}
                        className={clsx(
                          'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition',
                          pngMode === m
                            ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white'
                            : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200',
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    aria-label="PNG size in pixels"
                    disabled={pngMode === 'auto'}
                    value={pngValue}
                    onChange={(e) => setPngValue(Number(e.target.value))}
                    className={clsx(fieldCls, 'w-20 py-1 text-xs disabled:opacity-40')}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btn} onClick={actions.png} disabled={!hasDiagram}>
                    <Download className="h-4 w-4" /> PNG
                  </button>
                  <button type="button" className={btn} onClick={actions.svg} disabled={!hasDiagram}>
                    <Download className="h-4 w-4" /> SVG
                  </button>
                  <button type="button" className={btn} onClick={actions.mmd}>
                    <Download className="h-4 w-4" /> MMD
                  </button>
                  <button type="button" className={btn} onClick={actions.copyImage} disabled={!hasDiagram}>
                    <Copy className="h-4 w-4" /> Image
                  </button>
                  <button type="button" className={btn} onClick={actions.copyMarkdown}>
                    <Copy className="h-4 w-4" /> Markdown
                  </button>
                  <button type="button" className={btn} onClick={() => fileRef.current?.click()}>
                    <FileUp className="h-4 w-4" /> Open file
                  </button>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".mmd,.mermaid,.md,.txt"
                  className="hidden"
                  onChange={openFile}
                />
              </div>
            </section>
          </>
        )}

        {/* ---------- preview ---------- */}
        <main
          ref={previewRef}
          aria-label="Diagram preview"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={clsx(
            'relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden bg-zinc-50 active:cursor-grabbing dark:bg-zinc-950',
            showGrid &&
              'bg-[radial-gradient(circle,#d4d4d8_1px,transparent_1px)] bg-[length:20px_20px] dark:bg-[radial-gradient(circle,#3f3f46_1px,transparent_1px)]',
          )}
        >
          <div
            ref={svgHostRef}
            className="absolute left-0 top-0 origin-top-left"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
            // Output of mermaid.render with securityLevel 'strict' (sanitized by mermaid/DOMPurify).
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: svg }}
          />

          {!code.trim() && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-zinc-400">
              <Workflow className="h-10 w-10" />
              <p className="text-sm">Paste a Mermaid script to see the diagram</p>
            </div>
          )}

          <div className={clsx(pill, 'absolute right-3 top-3')}>
            <button
              type="button"
              className={iconBtn}
              onClick={() => setShowPanels((v) => !v)}
              aria-label={showPanels ? 'Hide editor' : 'Show editor'}
              title={showPanels ? 'Hide editor' : 'Show editor'}
            >
              {showPanels ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>
            <span className="mx-0.5 h-5 w-px bg-zinc-200 dark:bg-zinc-700" />
            <button type="button" className={clsx(iconBtn, 'w-auto px-2 text-xs font-semibold')} onClick={fit} aria-label="Fit to screen" title="Fit to screen">
              Fit
            </button>
            <button type="button" className={iconBtn} onClick={() => zoomCenter(1 / 1.25)} aria-label="Zoom out" title="Zoom out">
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="w-11 text-center text-xs tabular-nums text-zinc-500">{Math.round(view.s * 100)}%</span>
            <button type="button" className={iconBtn} onClick={() => zoomCenter(1.25)} aria-label="Zoom in" title="Zoom in">
              <ZoomIn className="h-4 w-4" />
            </button>
            {document.fullscreenEnabled && (
              <button
                type="button"
                className={iconBtn}
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
                title={isFullscreen ? 'Exit full screen' : 'Full screen'}
              >
                {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              </button>
            )}
          </div>

          <div className={clsx(pill, 'absolute bottom-3 left-3')}>
            <button
              type="button"
              className={clsx(iconBtn, showGrid && 'text-pink-600 dark:text-pink-400')}
              onClick={() => setShowGrid((v) => !v)}
              aria-label="Toggle grid"
              title="Toggle grid"
              aria-pressed={showGrid}
            >
              <Grid3x3 className="h-4 w-4" />
            </button>
          </div>

          {toast && (
            <div
              role="status"
              className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white shadow-xl dark:bg-white dark:text-zinc-900"
            >
              {toast}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
