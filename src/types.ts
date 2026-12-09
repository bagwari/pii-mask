/**
 * Built-in personal-data categories. Custom detectors may use any other string.
 */
export const PII_TYPES = [
  'AADHAAR',
  'AADHAAR_VID',
  'PAN',
  'PHONE',
  'EMAIL',
  'PASSPORT',
  'VOTER_ID',
  'DRIVING_LICENCE',
  'VEHICLE_REGISTRATION',
  'BANK_ACCOUNT',
  'IFSC',
  'UPI_ID',
  'CARD_NUMBER',
  'GSTIN',
  'ABHA_NUMBER',
  'ABHA_ADDRESS',
  'IP_ADDRESS',
  'DATE_OF_BIRTH',
  'PIN_CODE',
  'NAME',
  'ADDRESS',
  'CREDENTIAL',
] as const;

export type BuiltInPiiType = (typeof PII_TYPES)[number];

/** A built-in type, or any custom type name used by your own detectors. */
export type PiiType = BuiltInPiiType | (string & {});

/** A single piece of personal data found in a string. */
export interface PiiMatch {
  type: PiiType;
  /** The exact matched text. Treat it as personal data: do not log it. */
  value: string;
  /** Start offset (inclusive) in the scanned string. */
  start: number;
  /** End offset (exclusive) in the scanned string. */
  end: number;
  /** 0..1. Higher when a checksum validated or a context keyword was found nearby. */
  confidence: number;
  /** Name of the detector that produced the match. */
  detector: string;
}

/** A match found while scanning an object, with the path to the value. */
export interface PiiFinding extends Omit<PiiMatch, 'start' | 'end'> {
  /** Path to the value, e.g. `['customer', 'addresses', 0, 'line1']`. */
  path: (string | number)[];
  /** Offsets inside the string value; absent when the whole value was masked because of its key. */
  start?: number;
  end?: number;
  /** `'key'` when the field name identified the value, `'content'` when a detector matched. */
  source: 'key' | 'content';
}

export interface DetectionContext {
  /** The full text being scanned. */
  text: string;
  /** Offset of the candidate in `text`. */
  start: number;
  end: number;
}

/** Describes how to find one kind of personal data in text. */
export interface PiiDetector {
  /** Unique detector name. Defaults to the type. */
  name?: string;
  type: PiiType;
  /** Pattern to search for. The `g` and `d` flags are added automatically. */
  pattern: RegExp;
  /** If set, the masked span is this capture group instead of the whole match. */
  valueGroup?: number;
  /** Extra check on a candidate, e.g. a checksum. Return false to reject it. */
  validate?: (value: string, context: DetectionContext) => boolean;
  /** Lower-case words that, appearing shortly before a match, raise confidence. */
  contextKeywords?: readonly string[];
  /** If true, matches without a nearby context keyword are dropped. */
  contextRequired?: boolean;
  /** Characters before the match searched for context keywords. Default 40. */
  contextWindow?: number;
  /** Base confidence 0..1. Default 0.8. */
  confidence?: number;
  /** When matches overlap, the higher priority wins (then the longer match). Default 50. */
  priority?: number;
}

export interface MaskContext {
  type: PiiType;
  value: string;
  maskChar: string;
}

/**
 * - `partial`: keep a few characters (e.g. last 4 digits of Aadhaar) and mask the rest, keeping separators.
 * - `full`: mask every letter and digit, keeping length and separators.
 * - `redact`: replace with a label such as `[AADHAAR]`.
 * - `hash`: replace with a keyed HMAC-SHA256 pseudonym such as `[AADHAAR:9f86d081884c7d65]`. Needs `hashSecret`.
 * - `encrypt`: reversible. AES-256-GCM token such as `[PAN:e1:k1:…]`. Needs `encryption.key`. Undo with `unmask`.
 * - `tokenize`: reversible. Short token such as `[PAN:t1:…]` whose value is kept in `tokenVault`. Undo with `unmask`.
 * - a function: return the replacement yourself.
 */
export type MaskStrategy =
  | 'partial'
  | 'full'
  | 'redact'
  | 'hash'
  | 'encrypt'
  | 'tokenize'
  | ((ctx: MaskContext) => string);

/** The JavaScript type a value had before it was masked, so `unmask` can restore it. */
export type ValueKind = 'string' | 'number' | 'bigint' | 'date';

/** What a token vault stores for each token. */
export interface TokenRecord {
  type: PiiType;
  value: string;
  kind?: ValueKind;
}

/**
 * Storage for the `tokenize` strategy. Both methods are synchronous because masking is synchronous.
 * `tokenize` returns a token id made of letters, digits, `_` and `-` (at most 128 characters).
 */
export interface TokenVault {
  tokenize(record: TokenRecord): string;
  detokenize(id: string): TokenRecord | undefined;
}

export interface EncryptionOptions {
  /** 32-byte key: a Buffer, 64 hex characters or base64. See `generateEncryptionKey()`. */
  key: string | Buffer;
  /** Written into each token so keys can be rotated. Default `'k1'`. */
  keyId?: string;
  /** Older keys by id, still accepted by `unmask` after a rotation. */
  previousKeys?: Record<string, string | Buffer>;
  /**
   * Same value → same token, so encrypted values can still be joined or counted.
   * Reveals which records share a value. Default false (a fresh random IV each time).
   */
  deterministic?: boolean;
}

export interface UnmaskOptions {
  /** Throw if a token cannot be reversed (unknown key or token id, or altered token). Default false: leave it as is. */
  strict?: boolean;
  /** Only restore these types. Default: all. */
  types?: readonly PiiType[];
}

export type KeyRule = PiiType | false;

export interface PiiMaskerOptions {
  /** Only these types are detected. Default: all built-in types. */
  types?: readonly PiiType[];
  /** These types are never detected. */
  exclude?: readonly PiiType[];
  /** Default strategy for every type. Default `'partial'`. */
  strategy?: MaskStrategy;
  /** Per-type strategy overrides. */
  strategies?: Partial<Record<PiiType, MaskStrategy>>;
  /** Character used by `partial` and `full`. Default `'X'`. */
  maskChar?: string;
  /** Per-type number of trailing characters `partial` leaves visible. */
  visibleChars?: Partial<Record<PiiType, number>>;
  /** Template for `redact`. `{type}` is replaced by the type. Default `'[{type}]'`. */
  redactTemplate?: string;
  /** Secret key for the `hash` strategy. Required when `hash` is used. */
  hashSecret?: string | Buffer;
  /** Hex characters kept from the HMAC. Default 16. */
  hashLength?: number;
  /** Key settings for the reversible `encrypt` strategy (and for `unmask`). */
  encryption?: EncryptionOptions;
  /** Storage for the reversible `tokenize` strategy (and for `unmask`). */
  tokenVault?: TokenVault;
  /** Extra detectors, run together with the built-in ones. */
  detectors?: readonly PiiDetector[];
  /** Matches below this confidence are ignored. Default 0.5. */
  minConfidence?: number;
  /** Values that are never masked (exact strings, compared case-insensitively, or patterns). */
  allow?: readonly (string | RegExp)[];
  /**
   * Object mode: treat a field as personal data based on its name (e.g. `aadhaarNumber`, `email`, `name`).
   * Default true.
   */
  maskByKey?: boolean;
  /**
   * Object mode: extra or overriding key rules. Keys are compared after lower-casing and removing
   * anything that is not a letter or digit (so `first_name`, `firstName` and `First-Name` are the same).
   * Map a key to `false` to stop it from being treated as personal data.
   */
  keyRules?: Record<string, KeyRule>;
  /** Object mode: field names that are never inspected or changed. Compared after normalising like `keyRules`. */
  skipKeys?: readonly string[];
  /** Object mode: also scan numbers (e.g. phone numbers stored as numbers). Default true. */
  scanNumbers?: boolean;
  /** Object mode: nesting depth beyond which values are replaced with `[MAX_DEPTH]`. Default 64. */
  maxDepth?: number;
  /**
   * Find JSON objects and arrays inside strings (plain or string-escaped, as in CloudWatch and API Gateway logs),
   * mask them like objects, so field names such as `"name"` count, and write them back. Default true.
   */
  jsonInStrings?: boolean;
  /** Skip all detectors when one combined pre-pass finds no possible match. Default true. */
  prefilter?: boolean;
}
