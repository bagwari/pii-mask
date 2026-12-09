import { describe, expect, it } from 'vitest';
import { PiiMasker, maskObject, maskText, scanPii } from '../src/index.js';

describe('JSON inside strings', () => {
  it('masks a JSON object embedded in a log line, using field names', () => {
    const line = 'INFO request body: {"name":"Rahul Sharma","phone":"9876543210","city":"Pune","items":[{"sku":"A1"}]} done';
    expect(maskText(line)).toBe(
      'INFO request body: {"name":"RXXXX SXXXXX","phone":"XXXXXX3210","city":"Pune","items":[{"sku":"A1"}]} done',
    );
  });

  it('masks string-escaped JSON (CloudWatch / API Gateway style) and keeps it escaped', () => {
    const cw = String.raw`{"message":"{\"user\":{\"firstName\":\"Priya\",\"pan\":\"ABCPE1234F\"},\"ok\":true}","level":"info"}`;
    expect(maskText(cw)).toBe(String.raw`{"message":"{\"user\":{\"firstName\":\"PXXXX\",\"pan\":\"XXXXXX234F\"},\"ok\":true}","level":"info"}`);
    const raw = String.raw`payload: {\"email\":\"a@b.co\",\"note\":\"call 9876543210\"} end`;
    expect(maskText(raw)).toBe(String.raw`payload: {\"email\":\"X@b.co\",\"note\":\"call XXXXXX3210\"} end`);
  });

  it('masks JSON held in a string field of an object, and reports the path', () => {
    expect(maskObject({ body: '{"aadhaar":"234567890124","n":1}' })).toEqual({ body: '{"aadhaar":"XXXXXXXX0124","n":1}' });
    const [finding] = scanPii({ body: '{"user":{"email":"a@b.co"}}' });
    expect(finding).toMatchObject({ type: 'EMAIL', path: ['body', '<json>', 'user', 'email'], source: 'key' });
  });

  it('handles JSON nested inside JSON strings several levels deep', () => {
    const inner = JSON.stringify({ phone: '9876543210' });
    const middle = JSON.stringify({ payload: inner });
    const outer = JSON.stringify({ message: middle });
    const masked = JSON.parse(JSON.parse(JSON.parse(maskText(outer)).message).payload);
    expect(masked).toEqual({ phone: 'XXXXXX3210' });
  });

  it('leaves text with brackets that are not JSON, or JSON without PII, byte for byte', () => {
    const s = 'array [1, 2, 3] and [PAN] and { not json } and {"a": "b"}';
    expect(maskText(s)).toBe(s);
  });

  it('still masks plain text around and between JSON segments', () => {
    expect(maskText('from 9876543210 {"email":"a@b.co"} and {"x":1} to x@y.in')).toBe(
      'from XXXXXX3210 {"email":"X@b.co"} and {"x":1} to X@y.in',
    );
  });

  it('can be turned off', () => {
    expect(new PiiMasker({ jsonInStrings: false }).maskText('{"name":"Rahul"}')).toBe('{"name":"Rahul"}');
  });

  it('reports matches inside JSON with the offsets of the JSON segment', () => {
    const { matches } = new PiiMasker().maskTextWithMatches('x {"email":"a@b.co"}');
    expect(matches).toEqual([expect.objectContaining({ type: 'EMAIL', value: 'a@b.co', start: 2, end: 20 })]);
  });

  it('masks Error messages and stacks without losing the Error type', () => {
    const out = maskObject({ err: new Error('failed for rahul@example.com') });
    expect(out.err).toBeInstanceOf(Error);
    expect(out.err.message).toBe('failed for rXXXX@example.com');
    expect(out.err.stack).not.toContain('rahul@example.com');
  });
});

describe('combined pre-pass', () => {
  it('finds exactly the same matches as running every detector', () => {
    const on = new PiiMasker();
    const off = new PiiMasker({ prefilter: false });
    const samples = [
      'INFO GET /api 200 12ms',
      'Aadhaar 2345 6789 0124 and PAN ABCPE1234F',
      'call +91 98765 43210 or mail rahul@example.com',
      'DL MH14 20110062821, car MH 12 AB 1234, A/c no 123456789012 IFSC HDFC0001234',
      'Mr. Anil Kumar, DOB: 12/05/1990, PIN code 411001, otp: 482913',
      'nothing here at all',
      'abha rahul.s@abdm, card 4111 1111 1111 1111, ip 203.0.113.42',
    ];
    for (const s of samples) expect(on.detect(s)).toEqual(off.detect(s));
  });
});
