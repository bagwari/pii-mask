import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { describe, expect, it } from 'vitest';
import { PiiMasker, generateEncryptionKey } from '../src/index.js';
import { createMaskStream, maskFile } from '../src/stream.js';

const collect = async (chunks: (string | Buffer)[], stream = createMaskStream()) => {
  let out = '';
  await pipeline(Readable.from(chunks), stream, new Writable({ write(c, _e, cb) { out += String(c); cb(); } }));
  return out;
};

describe('createMaskStream', () => {
  it('masks line by line across chunk boundaries and keeps line endings', async () => {
    const out = await collect(['call 98765', '43210\r\n{"email":"a@', 'b.co"}\nlast PAN ABCPE1234F']);
    expect(out).toBe('call XXXXXX3210\r\n{"email":"X@b.co"}\nlast PAN XXXXXX234F');
  });

  it('decodes UTF-8 split across chunks', async () => {
    const buf = Buffer.from('नाम Name: Rahul Sharma\n');
    expect(await collect([buf.subarray(0, 2), buf.subarray(2)])).toBe('नाम Name: RXXXX SXXXXX\n');
  });

  it('caps memory on very long lines', async () => {
    const out = await collect(['x'.repeat(50) + ' a@b.co'], createMaskStream({}, { maxLineLength: 20 }));
    expect(out.length).toBe(57);
  });

  it('can unmask', async () => {
    const opts = { strategy: 'encrypt' as const, encryption: { key: generateEncryptionKey() } };
    const masked = new PiiMasker(opts).maskText('call 9876543210');
    expect(await collect([masked + '\n'], createMaskStream(opts, { mode: 'unmask' }))).toBe('call 9876543210\n');
  });

  it('maskFile writes a masked copy', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pii-'));
    writeFileSync(join(dir, 'in.log'), 'a@b.co\nok\n');
    await maskFile(join(dir, 'in.log'), join(dir, 'out.log'));
    expect(readFileSync(join(dir, 'out.log'), 'utf8')).toBe('X@b.co\nok\n');
  });
});

describe('CLI', () => {
  const cli = join(import.meta.dirname, '..', 'dist', 'cli.js');
  const run = (args: string[], input: string, env: Record<string, string> = {}) =>
    execFileSync(process.execPath, [cli, ...args], { input, env: { ...process.env, ...env } }).toString();

  it('masks stdin to stdout with options', () => {
    expect(run([], 'call 9876543210\n')).toBe('call XXXXXX3210\n');
    expect(run(['--strategy', 'redact', '--exclude', 'EMAIL'], 'a@b.co 9876543210\n')).toBe('a@b.co [PHONE]\n');
    expect(run(['--dictionaries'], 'met rahul sharma\n')).toBe('met rXXXX sXXXXX\n');
    const key = generateEncryptionKey();
    const enc = run(['-s', 'encrypt', '--key-env', 'K'], 'pan ABCPE1234F\n', { K: key });
    expect(enc).toMatch(/^pan \[PAN:e1:k1:/);
    expect(run(['--unmask', '--key-env', 'K'], enc, { K: key })).toBe('pan ABCPE1234F\n');
    expect(run(['--help'], '')).toContain('Usage: pii-mask');
  });
});
