#!/usr/bin/env node
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { indianDictionaryDetectors } from './dictionaries/index.js';
import { PiiMasker } from './masker.js';
import { createMaskStream } from './stream.js';
import type { MaskStrategy, PiiMaskerOptions } from './types.js';

const HELP = `Usage: pii-mask [options] [input-file]

Masks personal data in a file or stdin, line by line, and writes to stdout or --output.

Options:
  -o, --output <file>        Write here instead of stdout
  -s, --strategy <name>      partial (default), full, redact, hash, encrypt
      --types <A,B>          Only these types (e.g. AADHAAR,PAN,PHONE)
      --exclude <A,B>        Skip these types
      --min-confidence <n>   Drop matches below this confidence (default 0.5)
      --dictionaries         Also find Indian names and addresses with no title or label
      --no-json              Don't look for JSON inside lines
      --hash-secret-env <V>  Environment variable holding the secret for --strategy hash
      --key-env <V>          Environment variable holding the key for --strategy encrypt or --unmask
      --unmask               Restore values masked with --strategy encrypt
  -h, --help                 Show this help

Examples:
  pii-mask app.log > app.masked.log
  cat app.log | pii-mask --strategy redact --exclude IP_ADDRESS
  PII_KEY=... pii-mask --strategy encrypt --key-env PII_KEY in.log -o out.log
`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      output: { type: 'string', short: 'o' },
      strategy: { type: 'string', short: 's' },
      types: { type: 'string' },
      exclude: { type: 'string' },
      'min-confidence': { type: 'string' },
      dictionaries: { type: 'boolean' },
      'no-json': { type: 'boolean' },
      'hash-secret-env': { type: 'string' },
      'key-env': { type: 'string' },
      unmask: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return;
  }
  const list = (s: string | undefined) => s?.split(',').map((x) => x.trim()).filter(Boolean);
  const env = (name: string | undefined, flag: string): string => {
    const v = name ? process.env[name] : undefined;
    if (!v) throw new Error(`${flag} must name a set environment variable`);
    return v;
  };
  const opts: PiiMaskerOptions = {};
  if (values.strategy) opts.strategy = values.strategy as MaskStrategy;
  const types = list(values.types);
  if (types) opts.types = types;
  const exclude = list(values.exclude);
  if (exclude) opts.exclude = exclude;
  if (values['min-confidence']) opts.minConfidence = Number(values['min-confidence']);
  if (values.dictionaries) opts.detectors = indianDictionaryDetectors();
  if (values['no-json']) opts.jsonInStrings = false;
  if (opts.strategy === 'hash') opts.hashSecret = env(values['hash-secret-env'], '--hash-secret-env');
  if (opts.strategy === 'encrypt' || values.unmask) opts.encryption = { key: env(values['key-env'], '--key-env') };

  const input = positionals[0] ? createReadStream(positionals[0]) : process.stdin;
  const output = values.output ? createWriteStream(values.output) : process.stdout;
  await pipeline(input, createMaskStream(new PiiMasker(opts), { mode: values.unmask ? 'unmask' : 'mask' }), output);
}

main().catch((err: unknown) => {
  process.stderr.write(`pii-mask: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
