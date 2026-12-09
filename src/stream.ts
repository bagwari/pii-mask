import { createReadStream, createWriteStream } from 'node:fs';
import { Transform, type TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { PiiMasker } from './masker.js';
import type { PiiMaskerOptions } from './types.js';

export interface MaskStreamOptions {
  /** Called with `'mask'` (default) or `'unmask'` per line. */
  mode?: 'mask' | 'unmask';
  /**
   * Lines longer than this (in characters) are masked in pieces of this size, so memory stays bounded.
   * PII that straddles a cut can be missed. Default 1,000,000.
   */
  maxLineLength?: number;
}

/**
 * A Transform stream that masks text line by line (`\n` and `\r\n` endings are kept). Memory use stays flat
 * however large the input is, so it suits multi-gigabyte log files.
 *
 * ```ts
 * import { createReadStream, createWriteStream } from 'node:fs';
 * import { pipeline } from 'node:stream/promises';
 * import { createMaskStream } from '@manishb/pii-mask/stream';
 * await pipeline(createReadStream('app.log'), createMaskStream(), createWriteStream('app.masked.log'));
 * ```
 */
export function createMaskStream(masker?: PiiMasker | PiiMaskerOptions, options: MaskStreamOptions = {}): Transform {
  const m = masker instanceof PiiMasker ? masker : new PiiMasker(masker ?? {});
  const max = options.maxLineLength ?? 1_000_000;
  const apply = options.mode === 'unmask' ? (s: string) => m.unmaskText(s) : (s: string) => m.maskText(s);
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const processLine = (line: string): string => {
    const cr = line.endsWith('\r');
    const body = cr ? line.slice(0, -1) : line;
    return apply(body) + (cr ? '\r' : '');
  };

  return new Transform({
    transform(chunk: Buffer | string, _enc: BufferEncoding, cb: TransformCallback) {
      try {
        buffer += typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
        let out = '';
        let nl: number;
        while ((nl = buffer.indexOf('\n')) !== -1) {
          out += processLine(buffer.slice(0, nl)) + '\n';
          buffer = buffer.slice(nl + 1);
        }
        while (buffer.length > max) {
          out += apply(buffer.slice(0, max));
          buffer = buffer.slice(max);
        }
        cb(null, out);
      } catch (err) {
        cb(err as Error);
      }
    },
    flush(cb: TransformCallback) {
      try {
        buffer += decoder.decode();
        cb(null, buffer.length ? processLine(buffer) : '');
      } catch (err) {
        cb(err as Error);
      }
    },
  });
}

/** Masks a file line by line into another file. */
export async function maskFile(
  input: string,
  output: string,
  masker?: PiiMasker | PiiMaskerOptions,
  options?: MaskStreamOptions,
): Promise<void> {
  await pipeline(createReadStream(input), createMaskStream(masker, options), createWriteStream(output));
}
