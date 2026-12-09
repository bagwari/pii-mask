import { describe, expect, it } from 'vitest';
import { PiiMasker, maskObject, maskPii, scanPii, containsPii } from '../src/index.js';
import { aadhaar } from './helpers.js';

const a = aadhaar();

describe('maskObject', () => {
  it('masks by field name and by content, deep, without changing the input', () => {
    const input = {
      id: 17,
      customer: {
        firstName: 'Rahul',
        last_name: 'Sharma',
        'Mobile-Number': 9876543210,
        emailAddress: 'rahul@example.com',
        aadhaarNo: a,
        address: { line1: '12 MG Road', city: 'Pune', pincode: '411001' },
        notes: 'prefers calls on 9123456789',
      },
      items: [{ productName: 'Kettle', qty: 2, price: 1499.5 }],
      active: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    };
    const snapshot = structuredClone(input);
    const out = maskObject(input);
    expect(input).toEqual(snapshot);
    expect(out).toEqual({
      id: 17,
      customer: {
        firstName: 'RXXXX',
        last_name: 'SXXXXX',
        'Mobile-Number': 'XXXXXX3210',
        emailAddress: 'rXXXX@example.com',
        aadhaarNo: `XXXXXXXX${a.slice(8)}`,
        address: { line1: 'XX XX XXXX', city: 'XXXX', pincode: 'XXXXXX' },
        notes: 'prefers calls on XXXXXX6789',
      },
      items: [{ productName: 'Kettle', qty: 2, price: 1499.5 }],
      active: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
  });

  it('scans numbers that are personal data even without a telling key', () => {
    expect(maskObject({ x: 9876543210, y: 12 })).toEqual({ x: 'XXXXXX3210', y: 12 });
    expect(new PiiMasker({ scanNumbers: false }).maskObject({ x: 9876543210 })).toEqual({ x: 9876543210 });
  });

  it('applies the key type to arrays, Maps and Sets under that key', () => {
    const out = maskObject({
      phones: ['9876543210', '9123456789'],
      meta: new Map<string, unknown>([['email', 'a@b.co'], ['note', 'ok']]),
      tags: new Set(['a@b.co', 'plain']),
    });
    expect(out.phones).toEqual(['XXXXXX3210', 'XXXXXX6789']);
    expect(out.meta.get('email')).toBe('X@b.co');
    expect(out.meta.get('note')).toBe('ok');
    expect([...out.tags]).toEqual(['X@b.co', 'plain']);
  });

  it('keyRules add, override and disable field rules; skipKeys leaves fields alone', () => {
    const m = new PiiMasker({
      keyRules: { custRef: 'CUSTOMER_REF', name: false },
      strategies: { CUSTOMER_REF: 'redact' },
      skipKeys: ['traceId'],
    });
    expect(m.maskObject({ cust_ref: 'C-991', name: 'Blue Kettle', traceId: 'a@b.co' })).toEqual({
      cust_ref: '[CUSTOMER_REF]',
      name: 'Blue Kettle',
      traceId: 'a@b.co',
    });
  });

  it('maskByKey: false only uses content detection', () => {
    expect(new PiiMasker({ maskByKey: false }).maskObject({ firstName: 'Rahul', phone: '9876543210' })).toEqual({
      firstName: 'Rahul',
      phone: 'XXXXXX3210',
    });
  });

  it('handles cycles and keeps shared references shared', () => {
    const shared = { email: 'a@b.co' };
    const node: Record<string, unknown> = { left: shared, right: shared };
    node.self = node;
    const out = maskObject(node) as typeof node;
    expect(out.self).toBe(out);
    expect(out.left).toBe(out.right);
    expect(out.left).toEqual({ email: 'X@b.co' });
  });

  it('replaces values past maxDepth instead of leaking them', () => {
    const deep = { a: { b: { c: { phone: '9876543210' } } } };
    expect(new PiiMasker({ maxDepth: 2 }).maskObject(deep)).toEqual({ a: { b: '[MAX_DEPTH]' } });
  });

  it('masks Date values under a date-of-birth key', () => {
    expect(maskObject({ dob: new Date('1990-05-12T00:00:00Z') })).toEqual({ dob: 'XXXX-XX-XXXXX:XX:XX.XXXX' });
  });

  it('does not treat lookalike keys as personal data', () => {
    expect(maskObject({ zipFile: 'a.zip', footprint: 'small', productName: 'Kettle', upiEnabled: true })).toEqual({
      zipFile: 'a.zip',
      footprint: 'small',
      productName: 'Kettle',
      upiEnabled: true,
    });
  });

  it('works on top-level primitives and arrays', () => {
    expect(maskPii('mail a@b.co')).toBe('mail X@b.co');
    expect(maskPii(['a@b.co', 5, null])).toEqual(['X@b.co', 5, null]);
    expect(maskPii(null)).toBe(null);
  });
});

describe('scanPii / containsPii', () => {
  it('reports paths and sources', () => {
    const findings = scanPii({ user: { email: 'a@b.co', bio: 'PAN ABCPE1234F' } });
    expect(findings).toEqual([
      expect.objectContaining({ type: 'EMAIL', path: ['user', 'email'], source: 'key' }),
      expect.objectContaining({ type: 'PAN', path: ['user', 'bio'], source: 'content', value: 'ABCPE1234F', start: 4, end: 14 }),
    ]);
  });

  it('containsPii', () => {
    expect(containsPii('hello')).toBe(false);
    expect(containsPii('call 9876543210')).toBe(true);
    expect(containsPii({ deep: [{ x: 'a@b.co' }] })).toBe(true);
    expect(containsPii({ deep: [{ x: 'nothing' }] })).toBe(false);
  });
});
