import { PiiMasker } from '../masker.js';
import type { PiiMaskerOptions } from '../types.js';

/** A masker instance, or options to create one. */
export type MaskerInput = PiiMasker | PiiMaskerOptions | undefined;

export const resolveMasker = (m: MaskerInput): PiiMasker => (m instanceof PiiMasker ? m : new PiiMasker(m ?? {}));

export interface HttpMaskOptions {
  /** A masker, or options for one. Default: a masker with default options. */
  masker?: PiiMasker | PiiMaskerOptions;
  /** Called once per request after the response is sent, with masked request details. Use it to log. */
  log?: (entry: HttpLogEntry) => void;
  /** Replace the request body with its masked copy before your handlers run. Default false. */
  replaceBody?: boolean;
  /** Mask JSON response bodies before they are sent. Default false. */
  maskResponse?: boolean;
  /** Request headers to include, masked, in the log entry. Default none. */
  logHeaders?: readonly string[];
}

export interface HttpLogEntry {
  method: string;
  url: string;
  status: number;
  durationMs: number;
  body?: unknown;
  query?: unknown;
  headers?: Record<string, unknown>;
}

/** Masked views of the request, computed on first access. */
export interface MaskedRequest {
  readonly body: unknown;
  readonly query: unknown;
  readonly params: unknown;
  readonly url: string;
}

export function maskedView(masker: PiiMasker, get: () => { body: unknown; query: unknown; params: unknown; url: string }): MaskedRequest {
  const cache = new Map<string, unknown>();
  const lazy = <K extends keyof MaskedRequest>(k: K): MaskedRequest[K] => {
    if (!cache.has(k)) cache.set(k, masker.mask(get()[k]));
    return cache.get(k) as MaskedRequest[K];
  };
  return {
    get body() {
      return lazy('body');
    },
    get query() {
      return lazy('query');
    },
    get params() {
      return lazy('params');
    },
    get url() {
      return lazy('url');
    },
  };
}

export function pickHeaders(masker: PiiMasker, headers: Record<string, unknown>, names: readonly string[] | undefined) {
  if (!names?.length) return undefined;
  const out: Record<string, unknown> = {};
  for (const n of names) {
    const v = headers[n.toLowerCase()];
    if (v !== undefined) out[n.toLowerCase()] = masker.mask(v);
  }
  return out;
}
