import type { PiiMasker } from '../masker.js';
import { maskedView, pickHeaders, resolveMasker, type HttpMaskOptions, type MaskedRequest } from './shared.js';

export type { HttpLogEntry, HttpMaskOptions, MaskedRequest } from './shared.js';

interface FastifyRequestLike {
  method: string;
  url: string;
  body?: unknown;
  query?: unknown;
  params?: unknown;
  headers: Record<string, unknown>;
  pii?: MaskedRequest | null;
}
interface FastifyReplyLike {
  statusCode: number;
  getHeader(name: string): unknown;
}
interface FastifyLike {
  decorateRequest(name: string, value: unknown): unknown;
  addHook(name: string, fn: (...args: any[]) => unknown): unknown;
}

const STARTED = Symbol('piiMaskStarted');

/**
 * Fastify plugin. Adds `request.pii` (masked `body`, `query`, `params` and `url`), and optionally logs each
 * request with masked details, replaces the body or masks JSON responses. Registered without encapsulation,
 * so it applies to every route.
 *
 * ```ts
 * import { piiMaskFastify } from '@manishb/pii-mask/fastify';
 * await app.register(piiMaskFastify, { log: (entry) => app.log.info(entry) });
 * ```
 */
export function piiMaskFastify(fastify: FastifyLike, options: HttpMaskOptions, done: (err?: Error) => void): void {
  const m: PiiMasker = resolveMasker(options.masker);
  fastify.decorateRequest('pii', null);
  fastify.addHook('onRequest', (req: FastifyRequestLike & { [STARTED]?: number }, _reply: unknown, next: () => void) => {
    req[STARTED] = performance.now();
    next();
  });
  fastify.addHook('preHandler', (req: FastifyRequestLike, _reply: unknown, next: () => void) => {
    const original = { body: req.body, query: req.query, params: req.params, url: req.url };
    req.pii = maskedView(m, () => original);
    if (options.replaceBody && req.body !== undefined) req.body = req.pii.body;
    next();
  });
  if (options.maskResponse) {
    fastify.addHook('onSend', (_req: unknown, reply: FastifyReplyLike, payload: unknown, next: (err: null, p: unknown) => void) => {
      const type = String(reply.getHeader('content-type') ?? '');
      next(null, typeof payload === 'string' && type.includes('json') ? m.maskText(payload) : payload);
    });
  }
  if (options.log) {
    const log = options.log;
    fastify.addHook('onResponse', (req: FastifyRequestLike & { [STARTED]?: number }, reply: FastifyReplyLike, next: () => void) => {
      const view = req.pii ?? maskedView(m, () => ({ body: req.body, query: req.query, params: req.params, url: req.url }));
      const headers = pickHeaders(m, req.headers, options.logHeaders);
      log({
        method: req.method,
        url: view.url,
        status: reply.statusCode,
        durationMs: Math.round((performance.now() - (req[STARTED] ?? performance.now())) * 100) / 100,
        ...(req.body !== undefined ? { body: view.body } : {}),
        ...(req.query && Object.keys(req.query).length ? { query: view.query } : {}),
        ...(headers ? { headers } : {}),
      });
      next();
    });
  }
  done();
}

// Same effect as wrapping with fastify-plugin: hooks apply outside the plugin's own scope.
Object.assign(piiMaskFastify, {
  [Symbol.for('skip-override')]: true,
  [Symbol.for('fastify.display-name')]: '@manishb/pii-mask',
  [Symbol.for('plugin-meta')]: { name: '@manishb/pii-mask', fastify: '>=4' },
});

export default piiMaskFastify;
