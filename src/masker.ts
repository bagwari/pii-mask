import { BUILT_IN_DETECTORS } from './detectors.js';
import { normalizeKey, ruleForKey } from './keys.js';
import { applyMask, DEFAULT_VISIBLE_CHARS, type ApplyMaskOptions } from './mask.js';
import { REVERSIBLE_TOKEN, ValueCipher } from './reversible.js';
import { findJsonSegments, serializeSegment } from './json-segments.js';
import { buildPrefilter } from './prefilter.js';
import {
  PII_TYPES,
  type KeyRule,
  type MaskStrategy,
  type PiiDetector,
  type PiiFinding,
  type PiiMaskerOptions,
  type PiiMatch,
  type PiiType,
  type UnmaskOptions,
  type ValueKind,
} from './types.js';

interface CompiledDetector {
  name: string;
  type: PiiType;
  regex: RegExp;
  valueGroup: number;
  validate: PiiDetector['validate'];
  context: RegExp | undefined;
  contextRequired: boolean;
  contextWindow: number;
  confidence: number;
  priority: number;
}

interface Candidate extends PiiMatch {
  priority: number;
}

const BUILT_IN = new Set<string>(PII_TYPES);
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const withFlags = (re: RegExp, add: string): RegExp => new RegExp(re.source, [...new Set(re.flags + add)].join(''));

function compile(d: PiiDetector): CompiledDetector {
  const keywords = d.contextKeywords ?? [];
  return {
    name: d.name ?? d.type,
    type: d.type,
    regex: withFlags(d.pattern, 'gd'),
    valueGroup: d.valueGroup ?? 0,
    validate: d.validate,
    context: keywords.length
      ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${keywords.map((k) => escapeRe(k.toLowerCase())).join('|')})(?![\\p{L}\\p{N}])`, 'u')
      : undefined,
    contextRequired: d.contextRequired ?? false,
    contextWindow: d.contextWindow ?? 40,
    confidence: d.confidence ?? 0.8,
    priority: d.priority ?? 50,
  };
}

const isPlainObject = (v: object): boolean => {
  const proto = Object.getPrototypeOf(v);
  return proto === null || proto === Object.prototype;
};

/**
 * Detects and masks personal data. Create one instance with your options and reuse it:
 * patterns are compiled once in the constructor.
 */
export class PiiMasker {
  readonly #detectors: CompiledDetector[];
  readonly #strategy: MaskStrategy;
  readonly #strategies: Partial<Record<PiiType, MaskStrategy>>;
  readonly #maskOpts: ApplyMaskOptions;
  readonly #minConfidence: number;
  readonly #allowExact: Set<string>;
  readonly #allowPatterns: RegExp[];
  readonly #maskByKey: boolean;
  readonly #keyRules: Map<string, KeyRule>;
  readonly #skipKeys: Set<string>;
  readonly #scanNumbers: boolean;
  readonly #maxDepth: number;
  readonly #types: Set<string> | undefined;
  readonly #exclude: Set<string>;
  readonly #jsonInStrings: boolean;
  readonly #gates: RegExp[] | undefined;

  constructor(options: PiiMaskerOptions = {}) {
    this.#types = options.types ? new Set(options.types) : undefined;
    this.#exclude = new Set(options.exclude ?? []);
    this.#detectors = [...BUILT_IN_DETECTORS, ...(options.detectors ?? [])].filter((d) => this.isEnabled(d.type)).map(compile);
    this.#strategy = options.strategy ?? 'partial';
    this.#strategies = { ...options.strategies };
    this.#maskOpts = {
      maskChar: options.maskChar ?? 'X',
      visibleChars: { ...DEFAULT_VISIBLE_CHARS, ...options.visibleChars },
      redactTemplate: options.redactTemplate ?? '[{type}]',
      hashSecret: options.hashSecret,
      hashLength: options.hashLength ?? 16,
      cipher: options.encryption ? new ValueCipher(options.encryption) : undefined,
      vault: options.tokenVault,
    };
    const used = new Set<MaskStrategy | undefined>([this.#strategy, ...Object.values(this.#strategies)]);
    if (used.has('encrypt') && !options.encryption) {
      throw new Error('@manishb/pii-mask: the "encrypt" strategy needs the encryption option (encryption.key).');
    }
    if (used.has('tokenize') && !options.tokenVault) {
      throw new Error('@manishb/pii-mask: the "tokenize" strategy needs the tokenVault option (e.g. new InMemoryTokenVault()).');
    }
    const usesHash = this.#strategy === 'hash' || Object.values(this.#strategies).includes('hash');
    if (usesHash && (options.hashSecret === undefined || options.hashSecret.length === 0)) {
      throw new Error(
        '@manishb/pii-mask: the "hash" strategy needs a hashSecret. Unkeyed hashes of Aadhaar or phone numbers can be reversed by brute force.',
      );
    }
    this.#minConfidence = options.minConfidence ?? 0.5;
    this.#allowExact = new Set((options.allow ?? []).filter((a): a is string => typeof a === 'string').map((a) => a.toLowerCase()));
    this.#allowPatterns = (options.allow ?? []).filter((a): a is RegExp => a instanceof RegExp).map((r) => new RegExp(r.source, r.flags.replace(/[gy]/g, '')));
    this.#maskByKey = options.maskByKey ?? true;
    this.#keyRules = new Map(Object.entries(options.keyRules ?? {}).map(([k, v]) => [normalizeKey(k), v]));
    this.#skipKeys = new Set((options.skipKeys ?? []).map(normalizeKey));
    this.#scanNumbers = options.scanNumbers ?? true;
    this.#maxDepth = options.maxDepth ?? 64;
    this.#jsonInStrings = options.jsonInStrings ?? true;
    this.#gates = options.prefilter === false ? undefined : buildPrefilter(this.#detectors.map((d) => d.regex));
  }

  /** True if this type is detected and masked with the current options. */
  isEnabled(type: PiiType): boolean {
    if (this.#exclude.has(type)) return false;
    // `types` narrows the built-in types; custom types are on unless excluded.
    return !this.#types || this.#types.has(type) || !BUILT_IN.has(type);
  }

  #isAllowed(value: string): boolean {
    return this.#allowExact.has(value.toLowerCase()) || this.#allowPatterns.some((r) => r.test(value));
  }

  /** Finds personal data in a string. Matches never overlap and are sorted by position. */
  detect(text: string): PiiMatch[] {
    if (typeof text !== 'string' || text.length === 0) return [];
    // Fast path: one combined pass rules out text that no detector can match.
    if (this.#gates && !this.#gates.some((g) => g.test(text))) return [];
    const candidates: Candidate[] = [];
    let lowered: string | undefined;
    for (const d of this.#detectors) {
      for (const m of text.matchAll(d.regex)) {
        const span = m.indices?.[d.valueGroup];
        const value = m[d.valueGroup];
        if (!span || value === undefined || value.length === 0) continue;
        const [start, end] = span;
        if (d.validate && !d.validate(value, { text, start, end })) continue;
        let confidence = d.confidence;
        if (d.context) {
          lowered ??= text.toLowerCase();
          const before = lowered.slice(Math.max(0, start - d.contextWindow), start);
          const found = d.context.test(before);
          if (!found && d.contextRequired) continue;
          if (found) confidence = Math.min(1, Math.round((confidence + 0.15) * 100) / 100);
        }
        if (confidence < this.#minConfidence || this.#isAllowed(value)) continue;
        candidates.push({ type: d.type, value, start, end, confidence, detector: d.name, priority: d.priority });
      }
    }
    return resolveOverlaps(candidates);
  }

  /** True if the string (or any string or number inside an object) holds personal data. */
  containsPii(value: unknown): boolean {
    return typeof value === 'string' ? this.maskTextWithMatches(value).matches.length > 0 : this.scan(value).length > 0;
  }

  #strategyFor(type: PiiType): MaskStrategy {
    return this.#strategies[type] ?? this.#strategy;
  }

  /** Masks one value as a given type, ignoring detection. Useful when you already know what a field holds. */
  maskAs(type: PiiType, value: string): string {
    return applyMask(type, value, this.#strategyFor(type), this.#maskOpts);
  }

  /** Masks personal data in a string and also returns what was found. */
  maskTextWithMatches(text: string): { masked: string; matches: PiiMatch[] } {
    if (typeof text !== 'string') return { masked: text, matches: [] };
    const { masked, matches } = this.#maskText(text, 'string', [], 0);
    return { masked, matches };
  }

  /**
   * Masks a string. JSON objects or arrays inside it (plain or string-escaped, as in CloudWatch and
   * API Gateway logs) are parsed, masked like objects (so field names count) and written back.
   * For matches inside such JSON, `start`/`end` point at the whole JSON segment.
   */
  #maskText(
    text: string,
    kind: ValueKind,
    path: (string | number)[],
    depth: number,
  ): { masked: string; matches: PiiMatch[]; findings: PiiFinding[] } {
    const segments = this.#jsonInStrings && depth < this.#maxDepth ? findJsonSegments(text) : [];
    if (segments.length === 0) {
      const { masked, matches } = this.#maskPlain(text, kind);
      return { masked, matches, findings: matches.map((m) => ({ ...m, path, source: 'content' as const })) };
    }
    let out = '';
    let pos = 0;
    const matches: PiiMatch[] = [];
    const findings: PiiFinding[] = [];
    const plainPart = (from: number, to: number): void => {
      const part = this.#maskPlain(text.slice(from, to), 'string');
      out += part.masked;
      for (const m of part.matches) {
        const shifted = { ...m, start: m.start + from, end: m.end + from };
        matches.push(shifted);
        findings.push({ ...shifted, path, source: 'content' });
      }
    };
    for (const seg of segments) {
      plainPart(pos, seg.start);
      const inner: PiiFinding[] = [];
      const masked = this.#walk(seg.value, [...path, '<json>'], undefined, depth + 1, new WeakMap(), inner);
      if (inner.length === 0) out += text.slice(seg.start, seg.end);
      else {
        out += serializeSegment(masked, seg.escaped);
        findings.push(...inner);
        for (const f of inner) {
          matches.push({ type: f.type, value: f.value, start: seg.start, end: seg.end, confidence: f.confidence, detector: f.detector });
        }
      }
      pos = seg.end;
    }
    plainPart(pos, text.length);
    return { masked: out, matches, findings };
  }

  #maskPlain(text: string, kind: ValueKind): { masked: string; matches: PiiMatch[] } {
    const matches = this.detect(text);
    if (matches.length === 0) return { masked: text, matches };
    // A number that is one piece of PII as a whole keeps its kind, so unmask can give back a number.
    const whole = matches.length === 1 && matches[0]!.start === 0 && matches[0]!.end === text.length ? kind : 'string';
    let out = '';
    let pos = 0;
    for (const m of matches) {
      out += text.slice(pos, m.start) + applyMask(m.type, m.value, this.#strategyFor(m.type), this.#maskOpts, whole);
      pos = m.end;
    }
    return { masked: out + text.slice(pos), matches };
  }

  /** Masks personal data in a string. */
  maskText(text: string): string {
    return this.maskTextWithMatches(text).masked;
  }

  /**
   * Returns a masked deep copy of an object or array; the input is not changed.
   * Numbers that turn out to be personal data (e.g. a phone stored as a number) become masked strings.
   */
  maskObject<T>(value: T): T {
    return this.#walk(value, [], undefined, 0, new WeakMap(), undefined) as T;
  }

  /** Like `maskObject`, and also returns where personal data was found. */
  maskObjectWithFindings<T>(value: T): { masked: T; findings: PiiFinding[] } {
    const findings: PiiFinding[] = [];
    const masked = this.#walk(value, [], undefined, 0, new WeakMap(), findings) as T;
    return { masked, findings };
  }

  /** Lists personal data in any value without masking it. */
  scan(value: unknown): PiiFinding[] {
    return this.maskObjectWithFindings(value).findings;
  }

  /** Masks a string, or any object, array, Map or Set. */
  mask<T>(value: T): T {
    return (typeof value === 'string' ? this.maskText(value) : this.maskObject(value)) as T;
  }

  /** Restores values masked with the reversible `encrypt` or `tokenize` strategies in a string. Other text is left alone. */
  unmaskText(text: string, options: UnmaskOptions = {}): string {
    return typeof text === 'string' ? (this.#unmaskString(text, options, false) as string) : text;
  }

  /**
   * Returns a copy of an object with reversible tokens restored, at any depth.
   * Numbers, bigints and dates that were masked as whole values come back as their original type.
   */
  unmaskObject<T>(value: T, options: UnmaskOptions = {}): T {
    return this.#unwalk(value, options, new WeakMap()) as T;
  }

  /** Unmasks a string, or any object, array, Map or Set. */
  unmask<T>(value: T, options: UnmaskOptions = {}): T {
    return (typeof value === 'string' ? this.unmaskText(value, options) : this.unmaskObject(value, options)) as T;
  }

  #restore(type: string, keyId: string | undefined, payload: string | undefined, tokenId: string | undefined) {
    if (tokenId !== undefined) {
      const r = this.#maskOpts.vault?.detokenize(tokenId);
      return r && r.type === type ? { value: r.value, kind: r.kind ?? 'string' } : undefined;
    }
    return keyId && payload ? this.#maskOpts.cipher?.decrypt(type, keyId, payload) : undefined;
  }

  #unmaskString(s: string, opts: UnmaskOptions, restoreKind: boolean): unknown {
    if (!s.includes('[')) return s;
    let wholeKind: ValueKind = 'string';
    const out = s.replace(
      REVERSIBLE_TOKEN,
      (token: string, type: string, _body: string, keyId: string | undefined, payload: string | undefined, tokenId: string | undefined, offset: number) => {
        if (opts.types && !opts.types.includes(type)) return token;
        const r = this.#restore(type, keyId, payload, tokenId);
        if (!r) {
          if (opts.strict) throw new Error(`@manishb/pii-mask: could not unmask a ${type} token (unknown key or token id, or the token was altered).`);
          return token;
        }
        if (offset === 0 && token.length === s.length) wholeKind = r.kind;
        return r.value;
      },
    );
    if (!restoreKind || wholeKind === 'string') return out;
    if (wholeKind === 'number') return Number(out);
    if (wholeKind === 'bigint') return BigInt(out);
    return new Date(out);
  }

  #unwalk(value: unknown, opts: UnmaskOptions, seen: WeakMap<object, unknown>): unknown {
    if (typeof value === 'string') return this.#unmaskString(value, opts, true);
    if (typeof value !== 'object' || value === null) return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof Date) return new Date(value.getTime());
    if (value instanceof RegExp || ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value;
    if (Array.isArray(value)) {
      const out: unknown[] = [];
      seen.set(value, out);
      value.forEach((v, i) => {
        out[i] = this.#unwalk(v, opts, seen);
      });
      return out;
    }
    if (value instanceof Map) {
      const out = new Map();
      seen.set(value, out);
      for (const [k, v] of value) out.set(k, this.#unwalk(v, opts, seen));
      return out;
    }
    if (value instanceof Set) {
      const out = new Set();
      seen.set(value, out);
      for (const v of value) out.add(this.#unwalk(v, opts, seen));
      return out;
    }
    const out: Record<string, unknown> = isPlainObject(value) ? {} : Object.create(Object.getPrototypeOf(value));
    seen.set(value, out);
    for (const [k, v] of Object.entries(value)) out[k] = this.#unwalk(v, opts, seen);
    return out;
  }

  #maskString(
    s: string,
    path: (string | number)[],
    keyType: PiiType | undefined,
    findings: PiiFinding[] | undefined,
    kind: ValueKind = 'string',
    depth = 0,
  ): unknown {
    if (keyType !== undefined) {
      if (s.length === 0 || this.#isAllowed(s)) return s;
      findings?.push({ type: keyType, value: s, path, confidence: 1, detector: `key:${String(path.at(-1))}`, source: 'key' });
      return applyMask(keyType, s, this.#strategyFor(keyType), this.#maskOpts, kind);
    }
    const isNumber = kind === 'number';
    const { masked, matches, findings: found } = this.#maskText(s, kind, path, depth);
    findings?.push(...found);
    return isNumber && matches.length === 0 ? Number(s) : masked;
  }

  #walk(
    value: unknown,
    path: (string | number)[],
    keyType: PiiType | undefined,
    depth: number,
    seen: WeakMap<object, unknown>,
    findings: PiiFinding[] | undefined,
  ): unknown {
    switch (typeof value) {
      case 'string':
        return this.#maskString(value, path, keyType, findings, 'string', depth);
      case 'number':
        if (!Number.isFinite(value) || (keyType === undefined && !this.#scanNumbers)) return value;
        if (keyType === undefined && !Number.isInteger(value)) return value;
        return this.#maskString(String(value), path, keyType, findings, 'number', depth);
      case 'bigint':
        if (keyType === undefined && !this.#scanNumbers) return value;
        {
          const out = this.#maskString(value.toString(), path, keyType, findings, 'bigint');
          return out === value.toString() ? value : out;
        }
      case 'object':
        break;
      default:
        return value;
    }
    if (value === null) return value;
    if (depth >= this.#maxDepth) return this.#maskOpts.redactTemplate.replaceAll('{type}', 'MAX_DEPTH');
    if (seen.has(value)) return seen.get(value);

    if (value instanceof Date) {
      if (keyType === undefined) return new Date(value.getTime());
      return Number.isNaN(value.getTime()) ? value : this.#maskString(value.toISOString(), path, keyType, findings, 'date');
    }
    if (value instanceof RegExp || ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value;

    const next = depth + 1;
    if (value instanceof Error) {
      // message and stack are not enumerable, so copy them explicitly (loggers print them).
      const out = Object.create(Object.getPrototypeOf(value)) as Record<string, unknown>;
      seen.set(value, out);
      const define = (k: string, v: unknown): void => {
        Object.defineProperty(out, k, { value: v, writable: true, configurable: true, enumerable: false });
      };
      define('name', value.name);
      define('message', this.#maskString(value.message, [...path, 'message'], keyType, findings, 'string', next));
      if (typeof value.stack === 'string') define('stack', this.#maskString(value.stack, [...path, 'stack'], keyType, undefined, 'string', next));
      if ('cause' in value) define('cause', this.#walk(value.cause, [...path, 'cause'], keyType, next, seen, findings));
      for (const [k, v] of Object.entries(value)) {
        const child = this.#childKey(k, keyType);
        out[k] = child.skip ? v : this.#walk(v, [...path, k], child.type, next, seen, findings);
      }
      return out;
    }
    if (Array.isArray(value)) {
      const out: unknown[] = [];
      seen.set(value, out);
      value.forEach((v, i) => {
        out[i] = this.#walk(v, [...path, i], keyType, next, seen, findings);
      });
      return out;
    }
    if (value instanceof Map) {
      const out = new Map();
      seen.set(value, out);
      for (const [k, v] of value) {
        if (typeof k === 'string') {
          const child = this.#childKey(k, keyType);
          out.set(k, child.skip ? v : this.#walk(v, [...path, k], child.type, next, seen, findings));
        } else {
          out.set(k, this.#walk(v, [...path, String(k)], keyType, next, seen, findings));
        }
      }
      return out;
    }
    if (value instanceof Set) {
      const out = new Set();
      seen.set(value, out);
      let i = 0;
      for (const v of value) out.add(this.#walk(v, [...path, i++], keyType, next, seen, findings));
      return out;
    }

    const out: Record<string, unknown> = isPlainObject(value) ? {} : Object.create(Object.getPrototypeOf(value));
    seen.set(value, out);
    for (const [k, v] of Object.entries(value)) {
      const child = this.#childKey(k, keyType);
      out[k] = child.skip ? v : this.#walk(v, [...path, k], child.type, next, seen, findings);
    }
    return out;
  }

  /** Works out how a field is treated: skipped, masked as a known type, or scanned. */
  #childKey(key: string, inherited: PiiType | undefined): { skip: boolean; type: PiiType | undefined } {
    if (this.#skipKeys.has(normalizeKey(key))) return { skip: true, type: undefined };
    if (!this.#maskByKey) return { skip: false, type: undefined };
    const rule = ruleForKey(key, this.#keyRules);
    if (rule === false) return { skip: false, type: undefined };
    if (rule !== undefined && this.isEnabled(rule)) return { skip: false, type: rule };
    return { skip: false, type: inherited };
  }
}

/** Keeps the best non-overlapping matches: higher priority first, then longer, then earlier. */
function resolveOverlaps(candidates: Candidate[]): PiiMatch[] {
  candidates.sort((a, b) => b.priority - a.priority || b.end - b.start - (a.end - a.start) || a.start - b.start);
  const chosen: Candidate[] = [];
  // Mark taken characters so each overlap check costs the match length, not the number of matches.
  // Each detector's matches don't overlap each other, so the total work is linear in the text length.
  let size = 0;
  for (const c of candidates) if (c.end > size) size = c.end;
  const taken = new Uint8Array(size);
  outer: for (const c of candidates) {
    for (let i = c.start; i < c.end; i++) if (taken[i]) continue outer;
    taken.fill(1, c.start, c.end);
    chosen.push(c);
  }
  return chosen
    .sort((a, b) => a.start - b.start)
    .map(({ priority: _priority, ...m }) => m);
}
