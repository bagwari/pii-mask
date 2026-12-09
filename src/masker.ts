import { BUILT_IN_DETECTORS } from './detectors.js';
import { normalizeKey, ruleForKey } from './keys.js';
import { applyMask, DEFAULT_VISIBLE_CHARS, type ApplyMaskOptions } from './mask.js';
import {
  PII_TYPES,
  type KeyRule,
  type MaskStrategy,
  type PiiDetector,
  type PiiFinding,
  type PiiMaskerOptions,
  type PiiMatch,
  type PiiType,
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
    };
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
    return typeof value === 'string' ? this.detect(value).length > 0 : this.scan(value).length > 0;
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
    const matches = this.detect(text);
    if (matches.length === 0) return { masked: text, matches };
    let out = '';
    let pos = 0;
    for (const m of matches) {
      out += text.slice(pos, m.start) + this.maskAs(m.type, m.value);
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

  #maskString(
    s: string,
    path: (string | number)[],
    keyType: PiiType | undefined,
    findings: PiiFinding[] | undefined,
    isNumber = false,
  ): unknown {
    if (keyType !== undefined) {
      if (s.length === 0 || this.#isAllowed(s)) return s;
      findings?.push({ type: keyType, value: s, path, confidence: 1, detector: `key:${String(path.at(-1))}`, source: 'key' });
      return this.maskAs(keyType, s);
    }
    const { masked, matches } = this.maskTextWithMatches(s);
    if (findings) for (const m of matches) findings.push({ ...m, path, source: 'content' });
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
        return this.#maskString(value, path, keyType, findings);
      case 'number':
        if (!Number.isFinite(value) || (keyType === undefined && !this.#scanNumbers)) return value;
        if (keyType === undefined && !Number.isInteger(value)) return value;
        return this.#maskString(String(value), path, keyType, findings, keyType === undefined);
      case 'bigint':
        if (keyType === undefined && !this.#scanNumbers) return value;
        {
          const out = this.#maskString(value.toString(), path, keyType, findings, false);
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
      return Number.isNaN(value.getTime()) ? value : this.#maskString(value.toISOString(), path, keyType, findings);
    }
    if (value instanceof RegExp || ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value;

    const next = depth + 1;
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
  for (const c of candidates) {
    if (!chosen.some((k) => c.start < k.end && k.start < c.end)) chosen.push(c);
  }
  return chosen
    .sort((a, b) => a.start - b.start)
    .map(({ priority: _priority, ...m }) => m);
}
