// Local smoke test for api/mermaid.js: node scripts/try-mermaid-api.mjs <outDir>
// Set CHROME_PATH on macOS/Windows. On Linux it uses @sparticuz/chromium like Vercel does.
import { writeFileSync, mkdirSync } from 'fs';
import handler from '../api/mermaid.js';

const out = process.argv[2] || 'mermaid-api-out';
mkdirSync(out, { recursive: true });
const call = (query) => new Promise((resolve) => {
  const headers = {};
  const res = {
    statusCode: 200,
    setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    send(body) { resolve({ status: this.statusCode, headers, body }); return this; },
    end() { resolve({ status: this.statusCode, headers, body: '' }); return this; },
  };
  handler({ method: 'GET', url: `/api/mermaid?${query}` }, res);
});

const thai = 'flowchart LR\n  A[มีแล้ว] -->|ใช่| B{Ok?} --> C[(DB)]';
const cases = [
  ['svg', `code=${encodeURIComponent(thai)}`],
  ['png', `code=${encodeURIComponent(thai)}&format=png`],
  ['dark-png', `code=${encodeURIComponent('sequenceDiagram\n  A->>B: hi')}&format=png&theme=dark`],
  ['parse-error', `code=${encodeURIComponent('flowchart TD\n A --> (((')}`],
  ['empty', 'code='],
  ['xss', `code=${encodeURIComponent('flowchart LR\n A["<img src=x onerror=alert(1)><script>x</script>"] --> B\n click A href "javascript:alert(1)"')}`],
];
let failed = 0;
for (const [name, q] of cases) {
  const t0 = Date.now();
  const r = await call(q);
  const isPng = r.headers['content-type'] === 'image/png';
  const file = `${out}/${name}.${isPng ? 'png' : 'svg'}`;
  writeFileSync(file, r.body);
  const text = isPng ? '' : String(r.body);
  const unsafe = /<script|onerror=|javascript:/i.test(text);
  console.log(`${name.padEnd(12)} ${r.status} ${r.headers['content-type']} ${String(r.body.length).padStart(7)}B ${Date.now() - t0}ms${unsafe ? '  UNSAFE OUTPUT' : ''} -> ${file}`);
  if (unsafe) failed += 1;
}
process.exit(failed ? 1 : 0);
