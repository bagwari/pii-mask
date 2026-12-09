const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
] as const;

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
] as const;

const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9] as const;

const at = <T>(arr: readonly T[], i: number): T => arr[i] as T;

/** Returns only the digits in a string. */
export const digitsOnly = (value: string): string => value.replace(/\D/g, '');

/** True if the digit string passes the Verhoeff checksum (used by Aadhaar and its Virtual ID). */
export function verhoeffValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let c = 0;
  const rev = [...digits].reverse();
  for (let i = 0; i < rev.length; i++) {
    c = at(at(VERHOEFF_D, c), at(at(VERHOEFF_P, i % 8), Number(rev[i])));
  }
  return c === 0;
}

/** Computes the Verhoeff check digit to append to a digit string. */
export function verhoeffCheckDigit(digits: string): string {
  let c = 0;
  const rev = [...digits].reverse();
  for (let i = 0; i < rev.length; i++) {
    c = at(at(VERHOEFF_D, c), at(at(VERHOEFF_P, (i + 1) % 8), Number(rev[i])));
  }
  return String(at(VERHOEFF_INV, c));
}

/** True if the digit string passes the Luhn (mod 10) checksum used by payment cards. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

/** True for a 12-digit Aadhaar number (spaces or hyphens allowed) that passes the Verhoeff checksum. */
export function isValidAadhaar(value: string): boolean {
  const d = digitsOnly(value);
  return /^[2-9]\d{11}$/.test(d) && verhoeffValid(d);
}

/** True for a 16-digit Aadhaar Virtual ID that passes the Verhoeff checksum. */
export function isValidAadhaarVid(value: string): boolean {
  const d = digitsOnly(value);
  return /^\d{16}$/.test(d) && verhoeffValid(d);
}

/** Fourth character of a PAN: the holder's category (Person, Company, HUF, Firm, AOP, Trust, BOI, Local authority, Juridical person, Government, LLP). */
export const PAN_HOLDER_TYPES = 'PCHFATBLJGE';

/** True for a structurally valid PAN, e.g. `ABCPE1234F`. PAN has no public checksum. */
export function isValidPan(value: string): boolean {
  const v = value.toUpperCase();
  return /^[A-Z]{3}[A-Z]{2}\d{4}[A-Z]$/.test(v) && PAN_HOLDER_TYPES.includes(v[3] as string);
}

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Computes the GSTIN check character for the first 14 characters. */
export function gstinCheckChar(first14: string): string {
  const v = first14.toUpperCase();
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const code = GSTIN_CHARS.indexOf(v[i] as string);
    const product = code * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36] as string;
}

/** True for a 15-character GSTIN with a valid state code, embedded PAN and check character. */
export function isValidGstin(value: string): boolean {
  const v = value.toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) return false;
  const state = Number(v.slice(0, 2));
  if (!((state >= 1 && state <= 38) || state === 97 || state === 99)) return false;
  return gstinCheckChar(v.slice(0, 14)) === v[14];
}

/** True for an IFSC code: 4 letters (bank), a zero, and 6 letters or digits (branch). */
export function isValidIfsc(value: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value.toUpperCase());
}

/** True for a dotted IPv4 address with each part in 0..255. */
export function isValidIpv4(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255 && !(p.length > 1 && p.startsWith('0')));
}

/** Two-letter state and union territory codes used in Indian vehicle registrations and driving licences. */
export const INDIAN_STATE_CODES = new Set([
  'AN', 'AP', 'AR', 'AS', 'BR', 'CG', 'CH', 'DD', 'DL', 'DN', 'GA', 'GJ', 'HP', 'HR', 'JH', 'JK', 'KA', 'KL',
  'LA', 'LD', 'MH', 'ML', 'MN', 'MP', 'MZ', 'NL', 'OD', 'OR', 'PB', 'PY', 'RJ', 'SK', 'TN', 'TR', 'TS', 'UK',
  'UA', 'UP', 'WB', 'CT', 'TG',
]);
