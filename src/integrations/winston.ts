import type { PiiMasker } from '../masker.js';
import { resolveMasker, type MaskerInput } from './shared.js';

const SPLAT = Symbol.for('splat');

export interface WinstonFormat {
  transform: <T extends object>(info: T) => T;
}

/**
 * A winston format that masks the message and every metadata field. Put it first in `combine()`,
 * before formats such as `json()` or `printf()` that serialise the entry.
 *
 * ```ts
 * import winston from 'winston';
 * import { piiMaskFormat } from '@manishb/pii-mask/winston';
 * const logger = winston.createLogger({
 *   format: winston.format.combine(piiMaskFormat(), winston.format.json()),
 *   transports: [new winston.transports.Console()],
 * });
 * ```
 */
export function piiMaskFormat(masker?: MaskerInput): WinstonFormat {
  const m: PiiMasker = resolveMasker(masker);
  return {
    transform<T extends object>(entry: T): T {
      // Mask in place: winston keeps its own state in symbol keys, which must survive.
      const info = entry as Record<string | symbol, unknown>;
      for (const key of Object.keys(info)) {
        if (key !== 'level') info[key] = m.mask(info[key]);
      }
      const splat = info[SPLAT];
      if (Array.isArray(splat)) info[SPLAT] = splat.map((a) => m.mask(a));
      return entry;
    },
  };
}
