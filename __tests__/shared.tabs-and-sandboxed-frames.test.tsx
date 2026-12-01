/**
 * © 2026 MyDebugger Contributors – MIT License
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Tab, TabGroup, TabPanel } from '../src/design-system/components/navigation/TabGroup';
import { esmUrl } from '../src/tools/artifact-viewer/useArtifactCompiler';
import { buildSrcDoc } from '../src/tools/fetch-render/hooks/useFetchRender';

jest.mock('esbuild-wasm', () => ({}));

describe('TabGroup', () => {
  test('tabs wrapped in an element are shown, first one active, panels switch', () => {
    render(
      <TabGroup>
        <div className="wrapper">
          <Tab id="raw" label="Raw HTML" />
          <Tab id="meta" label="Meta Tags" />
        </div>
        <TabPanel id="raw">raw content</TabPanel>
        <TabPanel id="meta">meta content</TabPanel>
      </TabGroup>,
    );
    expect(screen.getByRole('tab', { name: 'Raw HTML' })).toBeInTheDocument();
    expect(screen.getByText('raw content')).toBeInTheDocument();
    expect(screen.queryByText('meta content')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Meta Tags' }));
    expect(screen.getByText('meta content')).toBeInTheDocument();
  });

  test('non-panel content next to the tabs is rendered (wizard steps)', () => {
    render(
      <TabGroup>
        <div>
          <Tab id="a" isActive onClick={() => {}}>1. Header</Tab>
        </div>
        <section>step body</section>
      </TabGroup>,
    );
    expect(screen.getByRole('tab', { name: '1. Header' })).toBeInTheDocument();
    expect(screen.getByText('step body')).toBeInTheDocument();
  });

  test('a TabPanel told its state works without a TabGroup; without state it still throws', () => {
    render(<TabPanel id="x" active>shown</TabPanel>);
    expect(screen.getByText('shown')).toBeInTheDocument();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<TabPanel id="y">nope</TabPanel>)).toThrow('TabPanel must be used within a TabGroup');
  });
});

describe('artifact viewer module urls', () => {
  test('react, its jsx runtime and react-dom share one pinned React; no private bundles', () => {
    expect(esmUrl('react')).toBe('https://esm.sh/react@18.2.0');
    expect(esmUrl('react/jsx-runtime')).toBe('https://esm.sh/react@18.2.0/jsx-runtime');
    expect(esmUrl('react-dom/client')).toBe('https://esm.sh/react-dom@18.2.0/client?deps=react@18.2.0');
    expect(esmUrl('lucide-react')).toBe('https://esm.sh/lucide-react?deps=react@18.2.0,react-dom@18.2.0');
    expect([esmUrl('react'), esmUrl('react-dom'), esmUrl('x')].some((u) => u.includes('bundle'))).toBe(false);
  });
});

describe('fetch & render frame document', () => {
  test('adds <base> for the fetched page and a relay that posts the DOM after the delay', () => {
    const doc = buildSrcDoc('<html><head><title>T</title></head><body><script src="/app.js"></script></body></html>', 'https://example.com/a', 2);
    expect(doc).toContain('<head><base href="https://example.com/a">');
    expect(doc).toMatch(/type:'dom'.*},2000\);/);
    expect(doc.indexOf('<base')).toBeLessThan(doc.indexOf('app.js'));
  });

  test('escapes the url and copes with documents lacking head/body', () => {
    const doc = buildSrcDoc('<p>hi</p>', 'https://e.com/?a="><script>', 0);
    expect(doc.startsWith('<base href="https://e.com/?a=&quot;>&lt;script>">')).toBe(true);
    expect(doc).toContain("type:'dom'");
  });
});
