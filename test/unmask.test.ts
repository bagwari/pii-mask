import { describe, expect, it } from 'vitest';
import { InMemoryTokenVault, PiiMasker, generateEncryptionKey, unmaskPii, type TokenRecord, type TokenVault } from '../src/index.js';
import { aadhaar } from './helpers.js';

const A = aadhaar();
const KEY = generateEncryptionKey();
const TEXT = `Aadhaar ${A}, PAN ABCPE1234F, call +91 98765 43210, mail rahul@example.com. password: hunter2`;

const payload = () => ({
  id: 7,
  customer: {
    firstName: 'Rahul',
    mobile: 9876543210,
    big: { pan: 'ABCPE1234F' },
    dob: new Date('1990-05-12T00:00:00Z'),
    aadhaarRef: 123456789012345678901234567890n,
    notes: `shared Aadhaar ${A} on call`,
    tags: new Set(['a@b.co', 'vip']),
    meta: new Map([['email', 'x@y.in']]),
  },
  createdAt: new Date('2026-01-01T00:00:00Z'),
});

describe('encrypt strategy', () => {
  const masker = new PiiMasker({ strategy: 'encrypt', encryption: { key: KEY } });

  it('masks into tokens and unmasks text back exactly, except credentials', () => {
    const masked = masker.maskText(TEXT);
    expect(masked).not.toContain(A);
    expect(masked).not.toContain('9876543210'.slice(-5));
    expect(masked).toMatch(/\[AADHAAR:e1:k1:[A-Za-z0-9_-]+\]/);
    expect(masked).toContain('password: [CREDENTIAL]');
    expect(masker.unmaskText(masked)).toBe(TEXT.replace('hunter2', '[CREDENTIAL]'));
  });

  it('round-trips a nested object and restores numbers, bigints and dates', () => {
    const input = payload();
    const masked = masker.maskObject(input);
    expect(typeof masked.customer.mobile).toBe('string');
    expect(JSON.stringify(masked, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))).not.toContain('Rahul');
    const back = masker.unmaskObject(masked);
    expect(back).toEqual(input);
    expect(back.customer.mobile).toBe(9876543210);
    expect(back.customer.dob).toBeInstanceOf(Date);
  });

  it('uses a random IV by default and a stable token with deterministic: true', () => {
    expect(masker.maskText('a@b.co')).not.toBe(masker.maskText('a@b.co'));
    const det = new PiiMasker({ strategy: 'encrypt', encryption: { key: KEY, deterministic: true } });
    expect(det.maskText('a@b.co')).toBe(det.maskText('a@b.co'));
    expect(det.maskText('a@b.co')).not.toBe(det.maskText('c@d.co'));
    expect(det.unmaskText(det.maskText('mail a@b.co'))).toBe('mail a@b.co');
  });

  it('leaves tokens it cannot open, or throws in strict mode', () => {
    const masked = masker.maskText('PAN ABCPE1234F');
    const other = new PiiMasker({ strategy: 'encrypt', encryption: { key: generateEncryptionKey() } });
    expect(other.unmaskText(masked)).toBe(masked);
    expect(() => other.unmaskText(masked, { strict: true })).toThrow(/could not unmask/);
    expect(new PiiMasker().unmaskText(masked)).toBe(masked);
  });

  it('detects tampering, including relabelling the type', () => {
    const masked = masker.maskText('PAN ABCPE1234F');
    const relabelled = masked.replace('[PAN:', '[EMAIL:');
    expect(masker.unmaskText(relabelled)).toBe(relabelled);
    const flipped = masked.replace(/:([A-Za-z0-9_-])([A-Za-z0-9_-]*)\]$/, (_m, c: string, rest: string) => `:${c === 'A' ? 'B' : 'A'}${rest}]`);
    expect(masker.unmaskText(flipped)).toBe(flipped);
  });

  it('supports key rotation through key ids', () => {
    const oldKey = generateEncryptionKey();
    const v1 = new PiiMasker({ strategy: 'encrypt', encryption: { key: oldKey, keyId: 'v1' } });
    const token = v1.maskText('9876543210');
    const v2 = new PiiMasker({ strategy: 'encrypt', encryption: { key: KEY, keyId: 'v2', previousKeys: { v1: oldKey } } });
    expect(v2.unmaskText(token)).toBe('9876543210');
    expect(v2.maskText('9876543210')).toMatch(/^\[PHONE:e1:v2:/);
  });

  it('accepts hex and Buffer keys and rejects bad ones', () => {
    const hex = Buffer.from(KEY, 'base64').toString('hex');
    expect(new PiiMasker({ strategy: 'encrypt', encryption: { key: hex } }).unmaskText(masker.maskText('a@b.co'))).toBe('a@b.co');
    expect(() => new PiiMasker({ strategy: 'encrypt', encryption: { key: 'short' } })).toThrow(/32 bytes/);
    expect(() => new PiiMasker({ strategy: 'encrypt' })).toThrow(/encryption option/);
    expect(() => new PiiMasker({ strategy: 'encrypt', encryption: { key: KEY, keyId: 'bad id' } })).toThrow(/keyId/);
  });

  it('can be used for some types only, and unmask can be limited by type', () => {
    const m = new PiiMasker({ strategies: { AADHAAR: 'encrypt' }, encryption: { key: KEY } });
    const masked = m.maskText(`Aadhaar ${A}, PAN ABCPE1234F`);
    expect(masked).toContain('PAN XXXXXX234F');
    expect(m.unmaskText(masked)).toBe(`Aadhaar ${A}, PAN XXXXXX234F`);
    expect(m.unmaskText(masked, { types: ['PAN'] })).toBe(masked);
  });
});

describe('tokenize strategy', () => {
  it('round-trips text and objects through an in-memory vault', () => {
    const vault = new InMemoryTokenVault();
    const masker = new PiiMasker({ strategy: 'tokenize', tokenVault: vault });
    const masked = masker.maskText(TEXT);
    expect(masked).toMatch(/\[PHONE:t1:[A-Za-z0-9_-]+\]/);
    expect(masker.unmaskText(masked)).toBe(TEXT.replace('hunter2', '[CREDENTIAL]'));

    const input = payload();
    expect(masker.unmaskObject(masker.maskObject(input))).toEqual(input);
  });

  it('gives the same token for the same value and supports erasure', () => {
    const vault = new InMemoryTokenVault();
    const masker = new PiiMasker({ strategy: 'tokenize', tokenVault: vault });
    const t1 = masker.maskText('a@b.co');
    expect(masker.maskText('a@b.co')).toBe(t1);
    expect(vault.size).toBe(1);
    expect(vault.forget('EMAIL', 'a@b.co')).toBe(1);
    expect(masker.unmaskText(t1)).toBe(t1); // erased: can no longer be restored
  });

  it('vault can be saved and restored', () => {
    const vault = new InMemoryTokenVault();
    const masked = new PiiMasker({ strategy: 'tokenize', tokenVault: vault }).maskText('call 9876543210');
    const restored = InMemoryTokenVault.fromJSON(JSON.parse(JSON.stringify(vault)));
    expect(new PiiMasker({ tokenVault: restored }).unmaskText(masked)).toBe('call 9876543210');
  });

  it('works with a custom vault and validates token ids', () => {
    const store = new Map<string, TokenRecord>();
    let n = 0;
    const vault: TokenVault = {
      tokenize: (r) => {
        const id = `tok_${++n}`;
        store.set(id, r);
        return id;
      },
      detokenize: (id) => store.get(id),
    };
    const m = new PiiMasker({ strategy: 'tokenize', tokenVault: vault });
    expect(m.maskText('PAN ABCPE1234F')).toBe('PAN [PAN:t1:tok_1]');
    expect(m.unmaskText('PAN [PAN:t1:tok_1]')).toBe('PAN ABCPE1234F');
    expect(m.unmaskText('[EMAIL:t1:tok_1]')).toBe('[EMAIL:t1:tok_1]'); // type must match the record

    const bad = new PiiMasker({ strategy: 'tokenize', tokenVault: { tokenize: () => 'has space', detokenize: () => undefined } });
    expect(() => bad.maskText('a@b.co')).toThrow(/tokenize must return/);
  });

  it('requires a vault', () => {
    expect(() => new PiiMasker({ strategy: 'tokenize' })).toThrow(/tokenVault/);
  });
});

describe('unmaskPii helper and mixed content', () => {
  it('unmasks with the same options used to mask, leaving other brackets alone', () => {
    const opts = { strategy: 'encrypt' as const, encryption: { key: KEY } };
    const masked = new PiiMasker(opts).mask({ note: 'see [ref:1] and a@b.co', list: ['[PAN]'] });
    expect(unmaskPii(masked, opts)).toEqual({ note: 'see [ref:1] and a@b.co', list: ['[PAN]'] });
  });

  it('rejects custom types that cannot form a token', () => {
    const m = new PiiMasker({
      strategy: 'encrypt',
      encryption: { key: KEY },
      detectors: [{ type: 'emp id', pattern: /EMP-\d{5}/ }],
    });
    expect(() => m.maskText('EMP-12345')).toThrow(/reversible strategy/);
  });
});
