import { describe, expect, it } from 'vitest';
import { PiiMasker, maskText, maskChars } from '../src/index.js';
import { aadhaar } from './helpers.js';

const a = aadhaar();
const spaced = `${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`;

describe('maskChars', () => {
  it('keeps separators and never reveals more than half', () => {
    expect(maskChars('1234-5678', '*', 0, 4)).toBe('****-5678');
    expect(maskChars('12', '*', 0, 4)).toBe('*2');
    expect(maskChars('a.b', '#', 1, 1)).toBe('a.#');
  });
});

describe('partial strategy (default)', () => {
  it.each([
    [`Aadhaar ${spaced}`, `Aadhaar XXXX XXXX ${a.slice(8)}`],
    ['PAN ABCPE1234F', 'PAN XXXXXX234F'],
    ['+91 98765 43210', '+91 XXXXX X3210'],
    ['rahul.sharma@example.com', 'rXXXX.XXXXXX@example.com'],
    ['upi rahul@okaxis', 'upi rXXXX@okaxis'],
    ['IFSC HDFC0001234', 'IFSC HDFCXXXXXXX'],
    ['card 4111 1111 1111 1111', 'card XXXX XXXX XXXX 1111'],
    ['Name: Rahul Sharma', 'Name: RXXXX SXXXXX'],
    ['DOB: 12/05/1990', 'DOB: XX/XX/XXXX'],
    ['password: hunter2', 'password: [CREDENTIAL]'],
  ])('%s', (input, expected) => {
    expect(maskText(input)).toBe(expected);
  });

  it('leaves text without personal data unchanged', () => {
    const s = 'Invoice 42 for ₹1,200 is due on Friday.';
    expect(maskText(s)).toBe(s);
  });
});

describe('strategies and options', () => {
  it('full', () => {
    expect(new PiiMasker({ strategy: 'full' }).maskText('call 9876543210')).toBe('call XXXXXXXXXX');
  });

  it('redact with a custom template', () => {
    const m = new PiiMasker({ strategy: 'redact', redactTemplate: '<{type}>' });
    expect(m.maskText('PAN ABCPE1234F, mail a@b.co')).toBe('PAN <PAN>, mail <EMAIL>');
  });

  it('hash is deterministic, keyed and format-insensitive', () => {
    const m = new PiiMasker({ strategy: 'hash', hashSecret: 'k1' });
    const h1 = m.maskText(a);
    expect(h1).toMatch(/^\[AADHAAR:[0-9a-f]{16}\]$/);
    expect(m.maskText(spaced)).toBe(h1);
    expect(new PiiMasker({ strategy: 'hash', hashSecret: 'k2' }).maskText(a)).not.toBe(h1);
    expect(m.maskText('+91 98765 43210')).toBe(m.maskText('9876543210'));
  });

  it('hash without a secret is rejected', () => {
    expect(() => new PiiMasker({ strategy: 'hash' })).toThrow(/hashSecret/);
    expect(() => new PiiMasker({ strategies: { PAN: 'hash' } })).toThrow(/hashSecret/);
  });

  it('per-type strategies, custom functions, maskChar and visibleChars', () => {
    const m = new PiiMasker({
      maskChar: '*',
      visibleChars: { PHONE: 2 },
      strategies: { EMAIL: 'redact', PAN: ({ value }) => `PAN(${value.length})` },
    });
    expect(m.maskText('9876543210 a@b.co ABCPE1234F')).toBe('********10 [EMAIL] PAN(10)');
  });

  it('types and exclude', () => {
    expect(new PiiMasker({ types: ['EMAIL'] }).maskText('a@b.co 9876543210')).toBe('X@b.co 9876543210');
    expect(new PiiMasker({ exclude: ['PHONE'] }).maskText('a@b.co 9876543210')).toBe('X@b.co 9876543210');
  });

  it('allow list', () => {
    const m = new PiiMasker({ allow: ['support@acme.in', /@acme\.in$/] });
    expect(m.maskText('mail support@acme.in or sales@acme.in or me@x.in')).toBe('mail support@acme.in or sales@acme.in or mX@x.in');
  });

  it('minConfidence drops low-confidence matches', () => {
    const strict = new PiiMasker({ minConfidence: 0.75 });
    expect(strict.maskText('ref K1234567')).toBe('ref K1234567');
    expect(strict.maskText('passport K1234567')).toBe('passport XXXXX567');
  });

  it('custom detectors', () => {
    const m = new PiiMasker({
      detectors: [{ type: 'EMPLOYEE_ID', pattern: /EMP-\d{5}/, contextKeywords: ['employee'] }],
      strategies: { EMPLOYEE_ID: 'redact' },
    });
    expect(m.maskText('employee EMP-12345 joined')).toBe('employee [EMPLOYEE_ID] joined');
    expect(m.detect('EMP-12345')[0]).toMatchObject({ type: 'EMPLOYEE_ID', detector: 'EMPLOYEE_ID' });
  });

  it('maskTextWithMatches returns offsets into the original string', () => {
    const { masked, matches } = new PiiMasker().maskTextWithMatches('hi a@b.co');
    expect(masked).toBe('hi X@b.co');
    expect(matches[0]).toMatchObject({ type: 'EMAIL', start: 3, end: 9 });
  });

  it('handles a large text quickly', () => {
    const chunk = `Name: Rahul Sharma, phone 9876543210, PAN ABCPE1234F, Address: 1 MG Road, Pune\n`;
    const big = chunk.repeat(2000);
    const t = performance.now();
    const out = maskText(big);
    expect(performance.now() - t).toBeLessThan(3000);
    expect(out).not.toContain('9876543210');
  });
});
