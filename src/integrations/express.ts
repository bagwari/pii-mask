import type { PiiMasker } from '../masker.js';
import { maskedView, pickHeaders, resolveMasker, type HttpMaskOptions, type MaskedRequest } from './shared.js';

export type { HttpLogEntry, HttpMaskOptions, MaskedRequest } from './shared.js';

interface Req {
  method: string;
  originalUrl?: string;
  url: string;
  body?: unknown;
  query?: unknown;
  params?: unknown;
  headers: Record<string, unknown>;
  pii?: MaskedRequest;
}
interface Res {
  statusCode: number;
  json?: (body: unknown) => unknown;
  once(event: 'finish', cb: () => void): unknown;
}

/**
 * Express middleware. Adds `req.pii` (masked `body`, `query`, `params` and `url`, computed on first use),
 * and optionally logs each request with masked details, replaces the body or masks JSON responses.
 *
 * ```ts
 * import { piiMaskExpress } from '@manishb/pii-mask/express';
 * app.use(express.json(), piiMaskExpress({ log: (entry) => logger.info(entry) }));
 * ```
 */
export function piiMaskExpress(options: HttpMaskOptions = {}) {
  const m: PiiMasker = resolveMasker(options.masker);
  return function piiMask(req: Req, res: Res, next: (err?: unknown) => void): void {
    const started = performance.now();
    const original = { body: req.body, query: req.query, params: req.params, url: req.originalUrl ?? req.url };
    const view = maskedView(m, () => ({ ...original, params: req.params }));
    req.pii = view;
    if (options.replaceBody && req.body !== undefined) req.body = view.body;
    if (options.maskResponse && typeof res.json === 'function') {
      const json = res.json.bind(res);
      res.json = (body: unknown) => json(m.mask(body));
    }
    if (options.log) {
      const log = options.log;
      res.once('finish', () => {
        const headers = pickHeaders(m, req.headers, options.logHeaders);
        log({
          method: req.method,
          url: view.url,
          status: res.statusCode,
          durationMs: Math.round((performance.now() - started) * 100) / 100,
          ...(original.body !== undefined ? { body: view.body } : {}),
          ...(original.query && Object.keys(original.query).length ? { query: view.query } : {}),
          ...(headers ? { headers } : {}),
        });
      });
    }
    next();
  };
}
