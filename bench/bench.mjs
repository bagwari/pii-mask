// Benchmark: node bench/bench.mjs (after npm run build). Uses only synthetic data.
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createPiiMasker } from '../dist/index.js';
import { indianDictionaryDetectors } from '../dist/dictionaries/index.js';
import { createMaskStream } from '../dist/stream.js';

const LINES = Number(process.env.BENCH_LINES ?? 100_000);
const clean = [
  'INFO 2026-12-09T08:00:01Z GET /api/v1/orders 200 12ms',
  'DEBUG cache hit key=orders:page:3 ttl=300',
  'INFO worker-7 processed batch 1842 in 233ms',
  'WARN retrying upstream call attempt=2 service=inventory',
];
const pii = [
  'INFO login user=rahul.sharma@example.com phone=+91 98765 43210',
  'INFO kyc submitted pan=ABCPE1234F aadhaar=2345 6789 0124',
  'INFO body={"name":"Priya Verma","mobile":"9123456789","upiId":"priya@okaxis"}',
];
const lines = Array.from({ length: LINES }, (_, i) => (i % 100 < 15 ? pii[i % pii.length] : clean[i % clean.length]));
const bytes = lines.reduce((n, l) => n + Buffer.byteLength(l) + 1, 0);

function time(label, fn, units, unitName) {
  fn(); // warm up
  const t = performance.now();
  fn();
  const ms = performance.now() - t;
  const mbps = (bytes / 1e6) / (ms / 1000);
  console.log(`${label.padEnd(44)} ${ms.toFixed(0).padStart(6)} ms  ${Math.round(units / (ms / 1000)).toLocaleString().padStart(10)} ${unitName}/s  ${unitName === 'lines' ? `${mbps.toFixed(1)} MB/s` : ''}`);
}

console.log(`Node ${process.version}, ${LINES.toLocaleString()} log lines (15% with PII), ${(bytes / 1e6).toFixed(1)} MB\n`);
const withGate = createPiiMasker();
const noGate = createPiiMasker({ prefilter: false });
const dict = createPiiMasker({ detectors: indianDictionaryDetectors() });
time('maskText, combined pre-pass (default)', () => lines.forEach((l) => withGate.maskText(l)), LINES, 'lines');
time('maskText, pre-pass off', () => lines.forEach((l) => noGate.maskText(l)), LINES, 'lines');
time('maskText, with dictionaries', () => lines.forEach((l) => dict.maskText(l)), LINES, 'lines');

const payload = {
  id: 1042,
  customer: { firstName: 'Rahul', lastName: 'Sharma', mobile: 9876543210, email: 'rahul@example.com', pan: 'ABCPE1234F' },
  address: { line1: '12 MG Road', city: 'Pune', pincode: '411001' },
  items: Array.from({ length: 10 }, (_, i) => ({ sku: `SKU-${i}`, qty: i, note: i === 3 ? 'call 9123456789' : 'ok' })),
};
const N = Math.max(1000, Math.round(LINES / 10));
time('maskObject, 30-field order payload', () => { for (let i = 0; i < N; i++) withGate.maskObject(payload); }, N, 'objects');

const t = performance.now();
let out = 0;
await pipeline(
  Readable.from(function* () { for (let i = 0; i < lines.length; i += 1000) yield lines.slice(i, i + 1000).join('\n') + '\n'; }()),
  createMaskStream(withGate),
  new Writable({ write(c, _e, cb) { out += c.length; cb(); } }),
);
const ms = performance.now() - t;
console.log(`${'createMaskStream, line by line'.padEnd(44)} ${ms.toFixed(0).padStart(6)} ms  ${Math.round(LINES / (ms / 1000)).toLocaleString().padStart(10)} lines/s  ${((bytes / 1e6) / (ms / 1000)).toFixed(1)} MB/s`);
