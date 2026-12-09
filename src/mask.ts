import { createHmac } from 'node:crypto';
import type { ValueCipher } from './reversible.js';
import type { MaskStrategy, PiiType, TokenVault, ValueKind } from './types.js';

/** Trailing characters left visible by the `partial` strategy, per type. Types not listed are fully masked. */
export const DEFAULT_VISIBLE_CHARS: Readonly<Record<string, number>> = {
  AADHAAR: 4, // matches UIDAI's "masked Aadhaar" format
  AADHAAR_VID: 4,
  PAN: 4,
  PHONE: 4,
  PASSPORT: 3,
  VOTER_ID: 4,
  DRIVING_LICENCE: 4,
  VEHICLE_REGISTRATION: 4,
  BANK_ACCOUNT: 4,
  CARD_NUMBER: 4,
  GSTIN: 4,
  ABHA_NUMBER: 4,
};

/** Types that are always fully replaced, whatever the strategy, unless a custom function is given. */
const ALWAYS_REDACT = new Set<PiiType>(['CREDENTIAL']);

const isAlnum = (c: string): boolean => /[\p{L}\p{N}]/u.test(c);

/**
 * Masks letters and digits in `value`, keeping `keepFirst` leading and `keepLast` trailing ones.
 * Separators (spaces, hyphens, dots, @ ...) are left in place so the format stays recognisable.
 */
export function maskChars(value: string, maskChar: string, keepFirst = 0, keepLast = 0): string {
  const chars = [...value];
  const total = chars.filter(isAlnum).length;
  // Never reveal more than half of the identifying characters.
  const budget = Math.floor(total / 2);
  const first = Math.min(keepFirst, budget);
  const last = Math.min(keepLast, budget - first);
  let seen = 0;
  return chars
    .map((c) => {
      if (!isAlnum(c)) return c;
      seen++;
      return seen <= first || seen > total - last ? c : maskChar;
    })
    .join('');
}

function partial(type: PiiType, value: string, maskChar: string, visible: Readonly<Record<string, number>>): string {
  switch (type) {
    case 'EMAIL':
    case 'UPI_ID':
    case 'ABHA_ADDRESS': {
      const at = value.lastIndexOf('@');
      return maskChars(value.slice(0, at), maskChar, 1, 0) + value.slice(at);
    }
    case 'PHONE': {
      const prefix = /^(?:(?:\+|00)?91[ -]?|0)(?=[6-9])/.exec(value)?.[0] ?? '';
      return prefix + maskChars(value.slice(prefix.length), maskChar, 0, visible.PHONE ?? 4);
    }
    case 'IFSC':
      // The first four letters identify the bank, not the person.
      return value.slice(0, 4) + maskChars(value.slice(4), maskChar);
    case 'NAME':
      return value.replace(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu, (w) => (w.length > 1 ? w[0] + maskChars(w.slice(1), maskChar) : w));
    default:
      return maskChars(value, maskChar, 0, visible[type] ?? 0);
  }
}

/** Normalises a value so the same identifier always hashes to the same pseudonym. */
function canonical(type: PiiType, value: string): string {
  switch (type) {
    case 'EMAIL':
    case 'UPI_ID':
    case 'ABHA_ADDRESS':
      return value.trim().toLowerCase();
    case 'PHONE': {
      const d = value.replace(/\D/g, '');
      return d.slice(-10);
    }
    case 'NAME':
    case 'ADDRESS':
      return value.trim().replace(/\s+/g, ' ').toLowerCase();
    default:
      return value.replace(/[\s-]/g, '').toUpperCase();
  }
}

export interface ApplyMaskOptions {
  maskChar: string;
  visibleChars: Readonly<Record<string, number>>;
  redactTemplate: string;
  hashSecret: string | Buffer | undefined;
  hashLength: number;
  cipher: ValueCipher | undefined;
  vault: TokenVault | undefined;
}

function checkTokenType(type: PiiType): void {
  if (!/^[A-Za-z0-9_]{1,64}$/.test(type)) {
    throw new Error(`@manishb/pii-mask: type "${type}" can't be used with a reversible strategy: use letters, digits and _ only.`);
  }
}

export function applyMask(
  type: PiiType,
  value: string,
  strategy: MaskStrategy,
  opts: ApplyMaskOptions,
  kind: ValueKind = 'string',
): string {
  if (typeof strategy === 'function') return strategy({ type, value, maskChar: opts.maskChar });
  const redacted = opts.redactTemplate.replaceAll('{type}', type);
  if (ALWAYS_REDACT.has(type)) return redacted;
  switch (strategy) {
    case 'redact':
      return redacted;
    case 'full':
      return maskChars(value, opts.maskChar);
    case 'hash': {
      if (opts.hashSecret === undefined) throw new Error('@manishb/pii-mask: the "hash" strategy needs the hashSecret option.');
      const digest = createHmac('sha256', opts.hashSecret).update(`${type}:${canonical(type, value)}`).digest('hex');
      return `[${type}:${digest.slice(0, opts.hashLength)}]`;
    }
    case 'partial':
      return partial(type, value, opts.maskChar, opts.visibleChars);
    case 'encrypt':
      checkTokenType(type);
      if (!opts.cipher) throw new Error('@manishb/pii-mask: the "encrypt" strategy needs the encryption option.');
      return opts.cipher.encrypt(type, value, kind);
    case 'tokenize': {
      checkTokenType(type);
      if (!opts.vault) throw new Error('@manishb/pii-mask: the "tokenize" strategy needs the tokenVault option.');
      const id = opts.vault.tokenize(kind === 'string' ? { type, value } : { type, value, kind });
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('@manishb/pii-mask: tokenVault.tokenize must return letters, digits, _ or - only.');
      return `[${type}:t1:${id}]`;
    }
    default:
      throw new Error(`@manishb/pii-mask: unknown strategy "${String(strategy)}".`);
  }
}
