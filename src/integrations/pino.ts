import type { PiiMasker } from '../masker.js';
import { resolveMasker, type MaskerInput } from './shared.js';

export interface PinoMaskingOptions {
  hooks: { streamWrite: (line: string) => string };
}

/**
 * pino options that mask each finished log line just before it is written. Because the whole JSON line is
 * masked (field names included), this covers the message, merged objects, errors and child-logger bindings.
 * Needs pino 8.14 or later.
 *
 * ```ts
 * import pino from 'pino';
 * import { withPiiMasking } from '@manishb/pii-mask/pino';
 * const logger = pino(withPiiMasking({ level: 'info' }));
 * ```
 */
export function piiMaskPino(masker?: MaskerInput): PinoMaskingOptions {
  const m: PiiMasker = resolveMasker(masker);
  return { hooks: { streamWrite: (line) => m.maskText(line) } };
}

/** Adds masking to your pino options, running after any `hooks.streamWrite` you already have. */
export function withPiiMasking<T extends Record<string, unknown>>(pinoOptions?: T, masker?: MaskerInput): T & PinoMaskingOptions {
  const base = (pinoOptions ?? {}) as Record<string, any>;
  const ours = piiMaskPino(masker).hooks.streamWrite;
  const user: ((s: string) => string) | undefined = base.hooks?.streamWrite;
  return {
    ...base,
    hooks: { ...base.hooks, streamWrite: (line: string) => ours(user ? user(line) : line) },
  } as T & PinoMaskingOptions;
}
