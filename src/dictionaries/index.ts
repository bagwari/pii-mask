import type { PiiDetector } from '../types.js';
import { INDIAN_CITIES, INDIAN_FIRST_NAMES, INDIAN_STATES, INDIAN_SURNAMES, NAME_STOPWORDS, STREET_WORDS } from './data.js';

export { INDIAN_CITIES, INDIAN_FIRST_NAMES, INDIAN_STATES, INDIAN_SURNAMES, NAME_STOPWORDS, STREET_WORDS };

export interface DictionaryOptions {
  /** Extra first names (or the full list when `replace` is true). */
  firstNames?: readonly string[];
  surnames?: readonly string[];
  cities?: readonly string[];
  states?: readonly string[];
  /** Words that end a street name, e.g. Road, Marg, Nagar. */
  streetWords?: readonly string[];
  /** Words that, after a first name, mean it is not a person (e.g. Hospital, Mandir). */
  stopwords?: readonly string[];
  /** Use only your lists instead of adding to the built-in ones. Default false. */
  replace?: boolean;
  /** Add name detectors. Default true. */
  names?: boolean;
  /** Add the unlabelled address detector. Default true. */
  addresses?: boolean;
}

const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';
const CAP_WORD = "\\p{Lu}\\p{Ll}+(?:['’-]\\p{L}\\p{Ll}*)*";
const HONORIFICS = new Set(['mr', 'mrs', 'ms', 'miss', 'mx', 'dr', 'shri', 'shrimati', 'smt', 'sri', 'kumari', 'km', 'prof']);

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&').replace(/\s+/g, '\\s+');
/** Longest first, so "New Delhi" wins over "Delhi". */
const alternation = (words: Iterable<string>): string =>
  [...new Set(words)]
    .filter((w) => w.trim().length > 0)
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join('|');

const merge = (base: readonly string[], extra: readonly string[] | undefined, replace: boolean): string[] =>
  replace && extra ? [...extra] : [...base, ...(extra ?? [])];

/**
 * Detectors that find Indian names and addresses without a title or label in front, using dictionaries of
 * common first names, surnames, cities, states and street words. Opt-in, because dictionaries trade some
 * false positives for recall:
 *
 * ```ts
 * import { createPiiMasker } from '@manishb/pii-mask';
 * import { indianDictionaryDetectors } from '@manishb/pii-mask/dictionaries';
 * const masker = createPiiMasker({ detectors: indianDictionaryDetectors() });
 * ```
 */
export function indianDictionaryDetectors(options: DictionaryOptions = {}): PiiDetector[] {
  const replace = options.replace ?? false;
  const first = merge(INDIAN_FIRST_NAMES, options.firstNames, replace);
  const last = merge(INDIAN_SURNAMES, options.surnames, replace);
  const cities = merge(INDIAN_CITIES, options.cities, replace);
  const states = merge(INDIAN_STATES, options.states, replace);
  const streets = merge(STREET_WORDS, options.streetWords, replace);
  const stop = new Set(
    [...merge(NAME_STOPWORDS, options.stopwords, replace), ...cities, ...states, ...streets].map((w) => w.toLowerCase()),
  );
  const firstSet = new Set(first.map((w) => w.toLowerCase()));

  const detectors: PiiDetector[] = [];
  if (options.names ?? true) {
    const FIRST = alternation(first);
    const LAST = alternation(last);
    detectors.push(
      {
        // "Rahul Sharma", "rahul k sharma": first name and surname both in the dictionaries; any case.
        name: 'name-dictionary-full',
        type: 'NAME',
        pattern: new RegExp(`${B}(?:${FIRST})(?:\\s+\\p{L}\\.?)?\\s+(?:${LAST})${E}`, 'iu'),
        confidence: 0.9,
        priority: 42,
      },
      {
        // "Priya Venkataraman": a known first name followed by one or two capitalised words.
        name: 'name-dictionary-first',
        type: 'NAME',
        pattern: new RegExp(`${B}(?:${FIRST})(?:\\s+(?:\\p{Lu}\\.|${CAP_WORD})){1,2}${E}`, 'u'),
        validate: (v) => v.split(/\s+/).slice(1).every((w) => !stop.has(w.replace(/\.$/, '').toLowerCase())),
        confidence: 0.65,
        priority: 41,
      },
      {
        // "Ketan Deshpande": a capitalised word followed by a known surname.
        name: 'name-dictionary-surname',
        type: 'NAME',
        pattern: new RegExp(`${B}${CAP_WORD}(?:\\s+\\p{Lu}\\.)?\\s+(?:${LAST})${E}`, 'u'),
        validate: (v) => {
          const head = (v.split(/\s+/)[0] ?? '').toLowerCase();
          return !HONORIFICS.has(head) && (firstSet.has(head) || !stop.has(head));
        },
        confidence: 0.7,
        priority: 41,
      },
    );
  }
  if (options.addresses ?? true) {
    const HOUSE =
      "(?:(?:Flat|House|Plot|Door|Shop|Room|Office|Unit|Bldg|Building|Wing|Block|H\\.?\\s?No|No)\\.?\\s*[-:#]?\\s*)?#?\\d[\\w/-]*";
    const WORD = "[\\p{Lu}0-9][\\p{L}\\p{N}.'’/-]*";
    const PIN = '[1-9]\\d{2}\\s?\\d{3}';
    const END = `(?:(?:${alternation(cities)})(?:[,\\s-]+(?:${alternation(states)}))?(?:[,\\s-]+${PIN})?|${PIN})`;
    detectors.push({
      // "Flat 4B, Sunshine Apartments, Linking Road, Bandra, Mumbai 400050": a street word, then a city or PIN code.
      name: 'address-dictionary',
      type: 'ADDRESS',
      pattern: new RegExp(
        `${B}(?:${HOUSE}[,\\s]+)?(?:${WORD}[,\\s]+){0,4}?(?:${alternation(streets)})\\.?(?:[,\\s]+${WORD}){0,8}?[,\\s]+${END}${E}`,
        'u',
      ),
      confidence: 0.75,
      priority: 85,
    });
  }
  return detectors;
}
