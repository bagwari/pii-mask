import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import type { EncryptionOptions, PiiType, TokenRecord, TokenVault, ValueKind } from './types.js';

/**
 * Reversible tokens look like:
 *   encrypted:  [PAN:e1:<keyId>:<base64url(iv | ciphertext | tag)>]
 *   tokenized:  [PAN:t1:<tokenId>]
 */
export const REVERSIBLE_TOKEN = /\[([A-Za-z0-9_]{1,64}):(e1:([A-Za-z0-9_-]{1,32}):([A-Za-z0-9_-]+)|t1:([A-Za-z0-9_-]{1,128}))\]/g;

const KEY_ID = /^[A-Za-z0-9_-]{1,32}$/;
const KIND_PREFIX: Record<ValueKind, string> = { string: 's', number: 'n', bigint: 'b', date: 'd' };
const PREFIX_KIND: Record<string, ValueKind> = { s: 'string', n: 'number', b: 'bigint', d: 'date' };

/** Creates a random 256-bit key, base64-encoded, for the `encrypt` strategy. Store it in a secret manager. */
export const generateEncryptionKey = (): string => randomBytes(32).toString('base64');

function parseKey(key: string | Buffer, label: string): Buffer {
  let buf: Buffer;
  if (Buffer.isBuffer(key)) buf = key;
  else if (/^[0-9a-fA-F]{64}$/.test(key)) buf = Buffer.from(key, 'hex');
  else buf = Buffer.from(key, 'base64');
  if (buf.length !== 32) {
    throw new Error(`@manishb/pii-mask: ${label} must be 32 bytes (a Buffer, 64 hex characters or base64). Use generateEncryptionKey().`);
  }
  return buf;
}

/** AES-256-GCM encryption of single values, with key ids for rotation. */
export class ValueCipher {
  readonly #keyId: string;
  readonly #keys = new Map<string, Buffer>();
  readonly #ivKey: Buffer | undefined;

  constructor(opts: EncryptionOptions) {
    this.#keyId = opts.keyId ?? 'k1';
    if (!KEY_ID.test(this.#keyId)) throw new Error('@manishb/pii-mask: encryption.keyId may only use letters, digits, _ and - (max 32).');
    for (const [id, k] of Object.entries(opts.previousKeys ?? {})) {
      if (!KEY_ID.test(id)) throw new Error(`@manishb/pii-mask: invalid key id "${id}" in encryption.previousKeys.`);
      this.#keys.set(id, parseKey(k, `encryption.previousKeys.${id}`));
    }
    const active = parseKey(opts.key, 'encryption.key');
    this.#keys.set(this.#keyId, active);
    // Deterministic mode derives the IV from the value with a separate HMAC key (SIV-style),
    // so equal values give equal tokens and nothing else leaks.
    this.#ivKey = opts.deterministic ? createHmac('sha256', active).update('pii-mask/iv').digest() : undefined;
  }

  encrypt(type: PiiType, value: string, kind: ValueKind): string {
    const key = this.#keys.get(this.#keyId) as Buffer;
    const plaintext = Buffer.from(KIND_PREFIX[kind] + value, 'utf8');
    const iv = this.#ivKey
      ? createHmac('sha256', this.#ivKey).update(`${type}\u0000`).update(plaintext).digest().subarray(0, 12)
      : randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(`${type}|${this.#keyId}`));
    const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const payload = Buffer.concat([iv, body, cipher.getAuthTag()]).toString('base64url');
    return `[${type}:e1:${this.#keyId}:${payload}]`;
  }

  /** Returns undefined when the key is unknown or the token was altered. */
  decrypt(type: string, keyId: string, payload: string): { value: string; kind: ValueKind } | undefined {
    const key = this.#keys.get(keyId);
    if (!key) return undefined;
    const raw = Buffer.from(payload, 'base64url');
    if (raw.length < 12 + 16 + 1) return undefined;
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
      decipher.setAAD(Buffer.from(`${type}|${keyId}`));
      decipher.setAuthTag(raw.subarray(raw.length - 16));
      const text = Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString('utf8');
      const kind = PREFIX_KIND[text[0] ?? ''];
      return kind ? { value: text.slice(1), kind } : undefined;
    } catch {
      return undefined;
    }
  }
}

/**
 * A token vault kept in process memory. Good for tests, scripts and short-lived jobs.
 * For production, implement `TokenVault` over a database or cache so tokens survive restarts.
 */
export class InMemoryTokenVault implements TokenVault {
  readonly #byId = new Map<string, TokenRecord>();
  readonly #byValue = new Map<string, string>();

  static #lookupKey = (r: Pick<TokenRecord, 'type' | 'value'> & { kind?: ValueKind | undefined }): string =>
    `${r.type}\u0000${r.kind ?? 'string'}\u0000${r.value}`;

  /** Restores a vault saved with `toJSON()`. */
  static fromJSON(entries: ReadonlyArray<[string, TokenRecord]>): InMemoryTokenVault {
    const v = new InMemoryTokenVault();
    for (const [id, r] of entries) {
      v.#byId.set(id, r);
      v.#byValue.set(InMemoryTokenVault.#lookupKey(r), id);
    }
    return v;
  }

  tokenize(record: TokenRecord): string {
    const lookup = InMemoryTokenVault.#lookupKey(record);
    const existing = this.#byValue.get(lookup);
    if (existing) return existing;
    const id = randomBytes(12).toString('base64url');
    this.#byId.set(id, { ...record });
    this.#byValue.set(lookup, id);
    return id;
  }

  detokenize(id: string): TokenRecord | undefined {
    const r = this.#byId.get(id);
    return r && { ...r };
  }

  /** Removes one token. Text still holding it can no longer be unmasked. */
  delete(id: string): boolean {
    const r = this.#byId.get(id);
    if (!r) return false;
    this.#byId.delete(id);
    this.#byValue.delete(InMemoryTokenVault.#lookupKey(r));
    return true;
  }

  /**
   * Removes every token for a value, e.g. to honour an erasure request.
   * Returns how many tokens were removed.
   */
  forget(type: PiiType, value: string): number {
    let n = 0;
    for (const [id, r] of this.#byId) {
      if (r.type === type && r.value === value && this.delete(id)) n++;
    }
    return n;
  }

  clear(): void {
    this.#byId.clear();
    this.#byValue.clear();
  }

  get size(): number {
    return this.#byId.size;
  }

  /** Entries for persisting the vault. They hold raw personal data: store them encrypted. */
  toJSON(): [string, TokenRecord][] {
    return [...this.#byId].map(([id, r]) => [id, { ...r }]);
  }
}
