/**
 * © 2026 MyDebugger Contributors – MIT License
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import mermaid from 'mermaid';
import { saveAs } from 'file-saver';
import clsx from 'clsx';
import {
  ArrowLeft,
  Copy,
  Download,
  FileUp,
  Grid3x3,
  Maximize,
  Minimize,
  PanelLeftClose,
  PanelLeftOpen,
  Share2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  decodeState,
  encodeState,
  MermaidTheme,
  pngSize,
  PngSizeMode,
  SAMPLES,
  THEMES,
} from './lib';

interface View {
  x: number;
  y: number;
  s: number;
}

const clampScale = (s: number) => Math.min(20, Math.max(0.05, s));

const btn =
  'inline-flex items-center justify-center gap-1.5 rounded-md bg-gray-100 px-3 py-2 text-sm font-medium hover:bg-gray-200 disabled:opacity-40 dark:bg-gray-800 dark:hover:bg-gray-700';
const iconBtn =
  'inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-gray-200 dark:hover:bg-gray-700';

export default function MermaidEditorPage() {
  const initial = useMemo(
    () => decodeState(window.location.hash) ?? { code: SAMPLES.Flowchart, theme: 'default' as MermaidTheme },
    [],
  );
  const [code, setCode] = useState(initial.code);
  const [theme, setTheme] = useState<MermaidTheme>(initial.theme);
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, s: 1 });
  const [showEditor, setShowEditor] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pngMode, setPngMode] = useState<PngSizeMode>('auto');
  const [pngValue, setPngValue] = useState(1080);
  const [toast, setToast] = useState('');

  const rootRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const svgHostRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const needsFit = useRef(true);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2000);
  };

  // Overlay covers the app shell; stop the page behind it from scrolling.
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

  // Debounced render + keep the URL hash in sync so reload/share keeps the diagram.
  useEffect(() => {
    window.history.replaceState(null, '', encodeState({ code, theme }));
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

  const svgString = () => {
    const el = svgEl();
    return el ? new XMLSerializer().serializeToString(el) : '';
  };

  const toPng = async (): Promise<Blob> => {
    const el = svgEl();
    if (!el) throw new Error('Nothing to export');
    const { width: w, height: h } = el.viewBox.baseVal;
    const size = pngSize(w, h, pngMode, pngValue);
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString())}`;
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

  const run = (label: string, fn: () => Promise<unknown> | unknown) => async () => {
    try {
      await fn();
      notify(label);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Action failed');
    }
  };

  const actions = {
    png: run('PNG downloaded', async () => saveAs(await toPng(), 'diagram.png')),
    svg: run('SVG downloaded', () =>
      saveAs(new Blob([svgString()], { type: 'image/svg+xml' }), 'diagram.svg'),
    ),
    mmd: run('MMD downloaded', () =>
      saveAs(new Blob([code], { type: 'text/plain;charset=utf-8' }), 'diagram.mmd'),
    ),
    copyImage: run('Image copied', () => {
      if (typeof ClipboardItem === 'undefined') throw new Error('Image clipboard not supported');
      // Passing the promise keeps Safari's user-gesture requirement satisfied.
      return navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng() })]);
    }),
    copyMarkdown: run('Markdown copied', () =>
      navigator.clipboard.writeText(`\`\`\`mermaid\n${code}\n\`\`\``),
    ),
    share: run('Share link copied', () => navigator.clipboard.writeText(window.location.href)),
  };

  const openFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    needsFit.current = true;
    setCode(await file.text());
  };

  const loadSample = (name: string) => {
    needsFit.current = true;
    setCode(SAMPLES[name]);
  };

  const onEditorKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    if (e.key === 'Escape') t.blur(); // keyboard escape hatch since Tab is captured
    if (e.key !== 'Tab' || e.shiftKey) return;
    e.preventDefault();
    t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end');
    setCode(t.value);
  };

  const lineCount = code.split('\n').length;
  const hasDiagram = Boolean(svg);

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 flex flex-col bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100"
    >
      <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-900">
        <Link to="/" className={iconBtn} aria-label="Back to MyDebugger">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="truncate whitespace-nowrap text-lg font-semibold text-pink-600 dark:text-pink-400">Mermaid Editor</h1>
        <div className="flex-1" />
        <label className="flex items-center gap-2 text-sm">
          <span className="hidden sm:inline">Theme</span>
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as MermaidTheme)}
            className="rounded-md border-gray-300 bg-white py-1 text-sm dark:border-gray-700 dark:bg-gray-800"
          >
            {THEMES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <button type="button" className={btn} onClick={actions.share}>
          <Share2 className="h-4 w-4" /> Share
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {showEditor && (
          <aside className="flex h-1/2 w-full flex-col gap-3 overflow-auto border-b border-gray-200 p-3 dark:border-gray-800 md:h-auto md:w-[38%] md:border-b-0 md:border-r">
            <section className="flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
              <div className="border-b border-gray-200 px-3 py-2 text-sm font-medium dark:border-gray-800">
                Code
              </div>
              <div className="flex min-h-0 flex-1 font-mono text-sm leading-6">
                <div
                  ref={gutterRef}
                  aria-hidden
                  className="select-none overflow-hidden bg-gray-50 px-2 pb-8 pt-2 text-right text-gray-400 dark:bg-gray-800/50"
                >
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <textarea
                  aria-label="Mermaid code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={onEditorKey}
                  onScroll={(e) => {
                    if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                  }}
                  wrap="off"
                  spellCheck={false}
                  className="flex-1 resize-none overflow-auto whitespace-pre border-0 bg-transparent p-2 font-mono text-sm leading-6 outline-none focus:ring-0"
                />
              </div>
            </section>

            {error && (
              <pre
                role="alert"
                className="max-h-32 overflow-auto whitespace-pre-wrap rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950 dark:text-red-300"
              >
                {error}
              </pre>
            )}

            <details className="rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Sample Diagrams</summary>
              <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
                {Object.keys(SAMPLES).map((name) => (
                  <button key={name} type="button" className={btn} onClick={() => loadSample(name)}>
                    {name}
                  </button>
                ))}
              </div>
            </details>

            <details open className="rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Actions</summary>
              <div className="flex flex-col gap-2 p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span>PNG size</span>
                  {(['auto', 'width', 'height'] as PngSizeMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={pngMode === m}
                      onClick={() => setPngMode(m)}
                      className={clsx(btn, 'capitalize', pngMode === m && 'ring-2 ring-pink-500')}
                    >
                      {m}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    aria-label="PNG size in pixels"
                    disabled={pngMode === 'auto'}
                    value={pngValue}
                    onChange={(e) => setPngValue(Number(e.target.value))}
                    className="w-24 rounded-md border-gray-300 bg-white py-1.5 text-sm disabled:opacity-40 dark:border-gray-700 dark:bg-gray-800"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" className={btn} onClick={actions.png} disabled={!hasDiagram}>
                    <Download className="h-4 w-4" /> PNG
                  </button>
                  <button type="button" className={btn} onClick={actions.svg} disabled={!hasDiagram}>
                    <Download className="h-4 w-4" /> SVG
                  </button>
                  <button type="button" className={btn} onClick={actions.mmd}>
                    <Download className="h-4 w-4" /> MMD
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" className={btn} onClick={() => fileRef.current?.click()}>
                    <FileUp className="h-4 w-4" /> Open file
                  </button>
                  <button type="button" className={btn} onClick={actions.copyImage} disabled={!hasDiagram}>
                    <Copy className="h-4 w-4" /> Image
                  </button>
                  <button type="button" className={btn} onClick={actions.copyMarkdown}>
                    <Copy className="h-4 w-4" /> Markdown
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
            </details>
          </aside>
        )}

        <main
          ref={previewRef}
          aria-label="Diagram preview"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={clsx(
            'relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden active:cursor-grabbing',
            showGrid &&
              'bg-[radial-gradient(circle,#d1d5db_1px,transparent_1px)] bg-[length:20px_20px] dark:bg-[radial-gradient(circle,#374151_1px,transparent_1px)]',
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

          <div className="absolute right-3 top-3 flex items-center gap-1 rounded-lg bg-white/90 p-1 shadow dark:bg-gray-900/90">
            <button
              type="button"
              className={iconBtn}
              onClick={() => setShowEditor((v) => !v)}
              aria-label={showEditor ? 'Hide editor' : 'Show editor'}
              title={showEditor ? 'Hide editor' : 'Show editor'}
            >
              {showEditor ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
            </button>
            <button type="button" className={iconBtn} onClick={fit} aria-label="Fit to screen" title="Fit to screen">
              <span className="px-1 text-xs font-semibold">Fit</span>
            </button>
            <button type="button" className={iconBtn} onClick={() => zoomCenter(1 / 1.25)} aria-label="Zoom out" title="Zoom out">
              <ZoomOut className="h-5 w-5" />
            </button>
            <span className="w-12 text-center text-xs tabular-nums">{Math.round(view.s * 100)}%</span>
            <button type="button" className={iconBtn} onClick={() => zoomCenter(1.25)} aria-label="Zoom in" title="Zoom in">
              <ZoomIn className="h-5 w-5" />
            </button>
            {document.fullscreenEnabled && (
              <button
                type="button"
                className={iconBtn}
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
                title={isFullscreen ? 'Exit full screen' : 'Full screen'}
              >
                {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
              </button>
            )}
          </div>

          <div className="absolute bottom-3 left-3 rounded-lg bg-white/90 p-1 shadow dark:bg-gray-900/90">
            <button
              type="button"
              className={clsx(iconBtn, showGrid && 'text-pink-600')}
              onClick={() => setShowGrid((v) => !v)}
              aria-label="Toggle grid"
              aria-pressed={showGrid}
            >
              <Grid3x3 className="h-5 w-5" />
            </button>
          </div>

          {toast && (
            <div
              role="status"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-gray-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-gray-100 dark:text-gray-900"
            >
              {toast}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
