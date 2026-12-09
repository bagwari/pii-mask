import { Writable } from 'node:stream';
import express from 'express';
import Fastify from 'fastify';
import pino from 'pino';
import winston from 'winston';
import { describe, expect, it } from 'vitest';
import { piiMaskPino, withPiiMasking } from '../src/integrations/pino.js';
import { piiMaskFormat } from '../src/integrations/winston.js';
import { piiMaskExpress, type HttpLogEntry } from '../src/integrations/express.js';
import { piiMaskFastify } from '../src/integrations/fastify.js';

const sink = () => {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _e, cb) {
      lines.push(...String(chunk).split('\n').filter(Boolean));
      cb();
    },
  });
  return { lines, stream };
};

describe('pino', () => {
  it('masks objects, messages, interpolation arguments, errors and child bindings', () => {
    const { lines, stream } = sink();
    const logger = pino(withPiiMasking({ level: 'info' }), stream);
    logger.info({ user: { phone: '9876543210', id: 7 } }, 'login for rahul@example.com');
    logger.info('pan %s', 'ABCPE1234F');
    logger.child({ customerEmail: 'a@b.co' }).warn('hi');
    logger.error(new Error('failed for 9123456789'));
    const [a, b, c, d] = lines.map((l) => JSON.parse(l));
    expect(a.user).toEqual({ phone: 'XXXXXX3210', id: 7 });
    expect(a.msg).toBe('login for rXXXX@example.com');
    expect(b.msg).toBe('pan XXXXXX234F');
    expect(c.customerEmail).toBe('X@b.co');
    expect(d.err.message).toBe('failed for XXXXXX6789');
    expect(lines.join('\n')).not.toMatch(/9876543210|ABCPE1234F|9123456789|rahul@example\.com/);
  });

  it('keeps existing hooks and accepts masker options', () => {
    const { lines, stream } = sink();
    const opts = withPiiMasking({ hooks: { streamWrite: (l: string) => l.replace('"hi"', '"hello"') } }, { strategy: 'redact' });
    pino(opts, stream).info({ email: 'a@b.co' }, 'hi');
    expect(JSON.parse(lines[0]!)).toMatchObject({ email: '[EMAIL]', msg: 'hello' });
    expect(piiMaskPino().hooks.streamWrite('{"phone":"9876543210"}')).toBe('{"phone":"XXXXXX3210"}');
  });
});

describe('winston', () => {
  it('masks message and metadata and keeps winston working', async () => {
    const { lines, stream } = sink();
    const logger = winston.createLogger({
      format: winston.format.combine(piiMaskFormat(), winston.format.json()),
      transports: [new winston.transports.Stream({ stream })],
    });
    logger.info('kyc for rahul@example.com', { pan: 'ABCPE1234F', nested: { note: 'call 9876543210' } });
    await new Promise((r) => setTimeout(r, 20));
    const entry = JSON.parse(lines[0]!);
    expect(entry).toEqual({ level: 'info', message: 'kyc for rXXXX@example.com', pan: 'XXXXXX234F', nested: { note: 'call XXXXXX3210' } });
  });
});

describe('express', () => {
  const run = async (app: express.Express, path: string, body: unknown) => {
    const server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const { port } = server.address() as { port: number };
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-email': 'a@b.co' },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    await new Promise((r) => setTimeout(r, 10));
    server.close();
    return json;
  };

  it('adds req.pii, logs masked requests and leaves the real body alone', async () => {
    const logs: HttpLogEntry[] = [];
    const app = express();
    app.use(express.json(), piiMaskExpress({ log: (e) => logs.push(e), logHeaders: ['x-user-email'] }));
    app.post('/kyc', (req, res) => res.json({ real: req.body, masked: (req as any).pii.body }));
    const out = await run(app, '/kyc?mobile=9876543210', { pan: 'ABCPE1234F' });
    expect(out).toEqual({ real: { pan: 'ABCPE1234F' }, masked: { pan: 'XXXXXX234F' } });
    expect(logs[0]).toMatchObject({
      method: 'POST',
      url: '/kyc?mobile=XXXXXX3210',
      status: 200,
      body: { pan: 'XXXXXX234F' },
      query: { mobile: 'XXXXXX3210' },
      headers: { 'x-user-email': 'X@b.co' },
    });
    expect(logs[0]!.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('can replace the body and mask JSON responses', async () => {
    const app = express();
    app.use(express.json(), piiMaskExpress({ replaceBody: true, maskResponse: true }));
    app.post('/echo', (req, res) => res.json({ got: req.body, extra: { email: 'x@y.in' } }));
    expect(await run(app, '/echo', { phone: '9876543210' })).toEqual({ got: { phone: 'XXXXXX3210' }, extra: { email: 'X@y.in' } });
  });
});

describe('fastify', () => {
  it('adds request.pii, logs masked requests and masks JSON responses', async () => {
    const logs: HttpLogEntry[] = [];
    const app = Fastify();
    await app.register(piiMaskFastify, { log: (e) => logs.push(e), maskResponse: true });
    app.post('/kyc', async (req) => ({ masked: (req as any).pii.body, user: { email: 'rahul@example.com' } }));
    const res = await app.inject({ method: 'POST', url: '/kyc?pan=ABCPE1234F', payload: { phone: '9876543210' } });
    expect(res.json()).toEqual({ masked: { phone: 'XXXXXX3210' }, user: { email: 'rXXXX@example.com' } });
    expect(logs[0]).toMatchObject({ method: 'POST', url: '/kyc?pan=XXXXXX234F', status: 200, body: { phone: 'XXXXXX3210' } });
    await app.close();
  });

  it('can replace the body', async () => {
    const app = Fastify();
    await app.register(piiMaskFastify, { replaceBody: true });
    app.post('/echo', async (req) => req.body);
    const res = await app.inject({ method: 'POST', url: '/echo', payload: { email: 'a@b.co' } });
    expect(res.json()).toEqual({ email: 'X@b.co' });
    await app.close();
  });
});
