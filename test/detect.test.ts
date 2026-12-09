import { describe, expect, it } from 'vitest';
import { detectPii, maskText, type PiiType } from '../src/index.js';
import { aadhaar, gstin, vid } from './helpers.js';

const types = (text: string): PiiType[] => detectPii(text).map((m) => m.type);
const values = (text: string): string[] => detectPii(text).map((m) => m.value);

describe('detectPii: positives', () => {
  const a = aadhaar();
  const cases: [string, string, PiiType, string][] = [
    ['Aadhaar plain', `id ${a} ok`, 'AADHAAR', a],
    ['Aadhaar spaced', `UID: ${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`, 'AADHAAR', `${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`],
    ['Aadhaar hyphenated', `${a.slice(0, 4)}-${a.slice(4, 8)}-${a.slice(8)}`, 'AADHAAR', `${a.slice(0, 4)}-${a.slice(4, 8)}-${a.slice(8)}`],
    ['Aadhaar VID with context', `VID ${vid()}`, 'AADHAAR_VID', vid()],
    ['PAN', 'PAN is ABCPE1234F.', 'PAN', 'ABCPE1234F'],
    ['PAN lower-case', 'pan abcpe1234f', 'PAN', 'abcpe1234f'],
    ['GSTIN', `GSTIN ${gstin()}`, 'GSTIN', gstin()],
    ['mobile', 'call 9876543210', 'PHONE', '9876543210'],
    ['mobile +91', 'm: +91 98765 43210', 'PHONE', '+91 98765 43210'],
    ['mobile +91-', '+91-9876543210', 'PHONE', '+91-9876543210'],
    ['mobile leading 0', '09876543210', 'PHONE', '09876543210'],
    ['landline with context', 'Tel: 022 24567890', 'PHONE', '022 24567890'],
    ['email', 'write to a.b+c@mail.example.co.in today', 'EMAIL', 'a.b+c@mail.example.co.in'],
    ['UPI', 'pay rahul.s@okhdfcbank now', 'UPI_ID', 'rahul.s@okhdfcbank'],
    ['UPI phone handle', 'upi 9876543210@ybl', 'UPI_ID', '9876543210@ybl'],
    ['ABHA address', 'abha rahul.s@abdm', 'ABHA_ADDRESS', 'rahul.s@abdm'],
    ['ABHA number', 'ABHA 12-3456-7890-1234', 'ABHA_NUMBER', '12-3456-7890-1234'],
    ['ABHA number plain', 'ABHA no 12345678901234', 'ABHA_NUMBER', '12345678901234'],
    ['passport', 'Passport No. K1234567', 'PASSPORT', 'K1234567'],
    ['voter id', 'EPIC ABC1234567', 'VOTER_ID', 'ABC1234567'],
    ['driving licence', 'DL MH14 20110062821', 'DRIVING_LICENCE', 'MH14 20110062821'],
    ['driving licence compact', 'licence KA0120150012345', 'DRIVING_LICENCE', 'KA0120150012345'],
    ['vehicle', 'car MH 12 AB 1234', 'VEHICLE_REGISTRATION', 'MH 12 AB 1234'],
    ['vehicle compact', 'DL3CAB1234', 'VEHICLE_REGISTRATION', 'DL3CAB1234'],
    ['vehicle BH series', '22 BH 1234 AA', 'VEHICLE_REGISTRATION', '22 BH 1234 AA'],
    ['bank account with context', 'A/c No: 50100123456789', 'BANK_ACCOUNT', '50100123456789'],
    ['IFSC', 'IFSC SBIN0001234', 'IFSC', 'SBIN0001234'],
    ['card', 'card 4111-1111-1111-1111', 'CARD_NUMBER', '4111-1111-1111-1111'],
    ['IPv4', 'from 203.0.113.42', 'IP_ADDRESS', '203.0.113.42'],
    ['DOB numeric', 'DOB: 12/05/1990', 'DATE_OF_BIRTH', '12/05/1990'],
    ['DOB ISO', 'date of birth 1990-05-12', 'DATE_OF_BIRTH', '1990-05-12'],
    ['DOB words', 'born on 3rd March 1988', 'DATE_OF_BIRTH', '3rd March 1988'],
    ['PIN code', 'Pincode: 560 001', 'PIN_CODE', '560 001'],
    ['name after honorific', 'Smt. Lakshmi Devi Rao visited', 'NAME', 'Lakshmi Devi Rao'],
    ['name with initial', 'Mr. R. K. Narayan', 'NAME', 'R. K. Narayan'],
    ['name label', "Father's Name: Suresh D'Souza", 'NAME', "Suresh D'Souza"],
    ['name s/o', 'S/O Ramesh Kumar', 'NAME', 'Ramesh Kumar'],
    ['address label', 'Address: 12, MG Road, Pune 411001\nnext', 'ADDRESS', '12, MG Road, Pune 411001'],
    ['address stops at next label', 'Addr: Flat 4, Indiranagar, Bengaluru, Phone: 9876543210', 'ADDRESS', 'Flat 4, Indiranagar, Bengaluru'],
    ['credential', 'password: hunter2', 'CREDENTIAL', 'hunter2'],
    ['otp', 'Your OTP is: 482913.', 'CREDENTIAL', '482913'],
  ];
  it.each(cases)('%s', (_label, text, type, value) => {
    const found = detectPii(text);
    expect(found.map((m) => [m.type, m.value])).toContainEqual([type, value]);
    const m = found.find((f) => f.type === type)!;
    expect(text.slice(m.start, m.end)).toBe(value);
  });
});

describe('detectPii: negatives', () => {
  it.each([
    ['invalid Aadhaar checksum', '234567890123'.slice(0, 11) + '9', 'AADHAAR'],
    ['Aadhaar starting with 1', aadhaar('12345678901'), 'AADHAAR'],
    ['PAN with bad holder type', 'ABCXE1234F', 'PAN'],
    ['phone starting with 5', '5876543210', 'PHONE'],
    ['phone inside longer number', '19876543210123', 'PHONE'],
    ['email-like domain is not UPI', 'me@gmail.com', 'UPI_ID'],
    ['bank account without context', 'order 50100123456789 shipped', 'BANK_ACCOUNT'],
    ['DOB without context', 'meeting on 12/05/2024', 'DATE_OF_BIRTH'],
    ['PIN without context', 'qty 411001', 'PIN_CODE'],
    ['card failing Luhn', 'card 4111 1111 1111 1112', 'CARD_NUMBER'],
    ['repeated digits card', '0000 0000 0000 0000', 'CARD_NUMBER'],
    ['invalid IP', '999.1.1.1', 'IP_ADDRESS'],
    ['version string with 5 parts', 'v1.2.3.4.5', 'IP_ADDRESS'],
    ['vehicle with unknown state', 'ZZ 12 AB 1234', 'VEHICLE_REGISTRATION'],
    ['DL with future year', 'MH14 20990062821', 'DRIVING_LICENCE'],
    ['VID without context', vid(), 'AADHAAR_VID'],
    ['plain prose', 'The quick brown fox jumps over the lazy dog.', 'NAME'],
    ['word containing pan', 'the pandemic ABCD', 'PAN'],
  ] as const)('%s', (_label, text, type) => {
    expect(types(text)).not.toContain(type);
  });

  it('returns nothing for empty or non-PII text', () => {
    expect(detectPii('')).toEqual([]);
    expect(detectPii('Order #123 total ₹4,500 delivered on time')).toEqual([]);
  });
});

describe('detectPii: overlaps and ordering', () => {
  it('returns non-overlapping matches sorted by position', () => {
    const text = `Phone: 9876543210, email x@y.in, Aadhaar ${aadhaar()}`;
    const found = detectPii(text);
    expect(found.map((m) => m.type)).toEqual(['PHONE', 'EMAIL', 'AADHAAR']);
    for (let i = 1; i < found.length; i++) expect(found[i]!.start).toBeGreaterThanOrEqual(found[i - 1]!.end);
  });

  it('prefers bank account over phone when there is account context', () => {
    expect(types('Account number 9876543210')).toEqual(['BANK_ACCOUNT']);
  });

  it('prefers email over UPI and does not split an email', () => {
    expect(values('rahul@example.com')).toEqual(['rahul@example.com']);
  });

  it('does not report the PAN embedded in a GSTIN separately', () => {
    expect(types(gstin())).toEqual(['GSTIN']);
  });

  it('raises confidence when a context keyword is near', () => {
    const [plain] = detectPii('K1234567');
    const [ctx] = detectPii('passport K1234567');
    expect(ctx!.confidence).toBeGreaterThan(plain!.confidence);
  });

  it('masks the name, not the honorific, after a name label', () => {
    expect(maskText('Name: Mr. John Doe')).toBe('Name: Mr. JXXX DXX');
    expect(maskText('nominee - Smt Jane Roe')).toBe('nominee - Smt JXXX RXX');
  });
});
