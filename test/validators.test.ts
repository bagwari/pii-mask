import { describe, expect, it } from 'vitest';
import {
  isValidAadhaar,
  isValidAadhaarVid,
  isValidGstin,
  isValidIfsc,
  isValidIpv4,
  isValidPan,
  luhnValid,
  verhoeffValid,
} from '../src/index.js';
import { aadhaar, gstin, vid } from './helpers.js';

describe('validators', () => {
  it('Verhoeff accepts generated check digits and rejects single-digit errors', () => {
    const a = aadhaar();
    expect(verhoeffValid(a)).toBe(true);
    const wrong = a.slice(0, 11) + String((Number(a[11]) + 1) % 10);
    expect(verhoeffValid(wrong)).toBe(false);
    expect(verhoeffValid('12a4')).toBe(false);
  });

  it('Aadhaar: 12 digits, not starting with 0 or 1, checksum valid, separators allowed', () => {
    const a = aadhaar();
    expect(isValidAadhaar(a)).toBe(true);
    expect(isValidAadhaar(`${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`)).toBe(true);
    expect(isValidAadhaar(aadhaar('12345678901'))).toBe(false);
    expect(isValidAadhaar('234567890123')).toBe(isValidAadhaar('234567890123') && verhoeffValid('234567890123'));
    expect(isValidAadhaarVid(vid())).toBe(true);
  });

  it('PAN checks the holder-type character', () => {
    expect(isValidPan('ABCPE1234F')).toBe(true);
    expect(isValidPan('abcpe1234f')).toBe(true);
    expect(isValidPan('ABCXE1234F')).toBe(false);
    expect(isValidPan('ABCP1234F')).toBe(false);
  });

  it('GSTIN checks state code and check character', () => {
    expect(isValidGstin('27AAPFU0939F1ZV')).toBe(true);
    expect(isValidGstin(gstin('29ABCDE1234F1Z'))).toBe(true);
    expect(isValidGstin('27AAPFU0939F1ZA')).toBe(false);
    expect(isValidGstin(gstin('45ABCDE1234F1Z'))).toBe(false);
  });

  it('Luhn, IFSC and IPv4', () => {
    expect(luhnValid('4111111111111111')).toBe(true);
    expect(luhnValid('4111111111111112')).toBe(false);
    expect(isValidIfsc('SBIN0001234')).toBe(true);
    expect(isValidIfsc('SBIN1001234')).toBe(false);
    expect(isValidIpv4('10.0.0.255')).toBe(true);
    expect(isValidIpv4('10.0.0.256')).toBe(false);
    expect(isValidIpv4('10.01.0.1')).toBe(false);
  });
});
