/**
 * © 2025 MyDebugger Contributors – MIT License
 */
import { useEffect, useRef, useState } from 'react';
import { fetchSnapshot, parseMetadata, Metadata } from '../../pre-rendering-tester/lib/prerender';
import { AGENTS } from '../../pre-rendering-tester/hooks/usePreRenderingTester';
import { copyText } from '../../../shared/utils/clipboard';

export type ExportFormat = 'html' | 'json';

const escapeAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Fetched HTML for a sandboxed srcdoc frame: <base> makes the page's relative scripts/styles load
 * from its own site (not ours), and an injected script relays console output and the DOM after `delay`.
 */
export const buildSrcDoc = (html: string, pageUrl: string, delay: number): string => {
  const base = `<base href="${escapeAttr(pageUrl)}">`;
  const withBase = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + base) : base + html;
  const relay = `<script>(function(){['log','warn','error'].forEach(function(t){var o=console[t];console[t]=function(){var a=[].slice.call(arguments);parent.postMessage({type:'log',message:t+': '+a.join(' ')},'*');o.apply(console,a);};});window.onerror=function(m){parent.postMessage({type:'log',message:'error: '+m},'*');};setTimeout(function(){parent.postMessage({type:'dom',html:document.documentElement.outerHTML},'*');},${Math.max(0, Number(delay) || 0) * 1000});})();</script>`;
  return /<\/body>/i.test(withBase) ? withBase.replace(/<\/body>/i, `${relay}</body>`) : withBase + relay;
};

export const useFetchRender = () => {
  const [url, setUrl] = useState('');
  const [delay, setDelay] = useState(2); // seconds
  const [userAgent, setUserAgent] = useState(AGENTS[3].id); // Desktop Chrome default
  const [rawHtml, setRawHtml] = useState('');
  const [renderedHtml, setRenderedHtml] = useState('');
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('html');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [redirectChain, setRedirectChain] = useState<string[]>([]);
  const [status, setStatus] = useState<number | null>(null);

  const agentIds = AGENTS.map(a => a.id);

  const run = async () => {
    if (!url) return;
    setLoading(true);
    setError('');
    setRenderedHtml('');
    setLogs([]);
    setMetadata(null);
    try {
      const agent = AGENTS.find(a => a.id === userAgent);
      // fetchSnapshot already goes through proxy; expand with basic redirect capture via headers if provided by API
      const snap = await fetchSnapshot(url, agent ? agent.ua : userAgent);
      setStatus(snap.status);
      // naive redirect hint from HTML meta refresh
      const metaRefresh = /<meta[^>]*http-equiv=["']refresh["'][^>]*content=["'][0-9]+;\s*url=([^"']+)/i.exec(snap.html)?.[1];
      setRedirectChain(metaRefresh ? [url, metaRefresh] : []);
      setRawHtml(snap.html);
      setMetadata(parseMetadata(snap.html));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // The page runs in a sandboxed (opaque-origin) frame, so it reports logs and its DOM by postMessage.
  useEffect(() => {
    if (!rawHtml) return undefined;
    const handler = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (ev.data?.type === 'log') setLogs(l => [...l, String(ev.data.message)]);
      if (ev.data?.type === 'dom' && typeof ev.data.html === 'string') {
        setRenderedHtml(ev.data.html);
        setMetadata(parseMetadata(ev.data.html));
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [rawHtml]);

  const srcDoc = rawHtml ? buildSrcDoc(rawHtml, url, delay) : undefined;

  const copyOutput = async () => {
    const html = renderedHtml || rawHtml;
    if (!html) return;
    if (exportFormat === 'html') {
      await copyText(html);
    } else {
      await copyText(JSON.stringify({ rawHtml, renderedHtml, metadata }, null, 2));
    }
  };

  const exportOutput = () => {
    const html = renderedHtml || rawHtml;
    if (!html) return;
    const data =
      exportFormat === 'html'
        ? html
        : JSON.stringify({ rawHtml, renderedHtml, metadata }, null, 2);
    const type = exportFormat === 'html' ? 'text/html' : 'application/json';
    const ext = exportFormat === 'html' ? 'html' : 'json';
    const blob = new Blob([data], { type });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = `rendered.${ext}`;
    a.click();
    URL.revokeObjectURL(href);
  };

  return {
    url,
    setUrl,
    delay,
    setDelay,
    userAgent,
    setUserAgent,
    exportFormat,
    setExportFormat,
    agentIds,
    run,
    loading,
    error,
    iframeRef,
    srcDoc,
    rawHtml,
    renderedHtml,
    metadata,
    logs,
    status,
    redirectChain,
    copyOutput,
    exportOutput,
  };
};

export default useFetchRender;
