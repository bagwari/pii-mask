import { PiiMasker } from './masker.js';
import type { PiiFinding, PiiMaskerOptions, PiiMatch } from './types.js';

export { PiiMasker } from './masker.js';
export { BUILT_IN_DETECTORS } from './detectors.js';
export { DEFAULT_KEY_RULES, normalizeKey } from './keys.js';
export { DEFAULT_VISIBLE_CHARS, maskChars } from './mask.js';
export {
  isValidAadhaar,
  isValidAadhaarVid,
  isValidGstin,
  isValidIfsc,
  isValidIpv4,
  isValidPan,
  luhnValid,
  verhoeffValid,
  verhoeffCheckDigit,
  gstinCheckChar,
} from './validators.js';
export * from './types.js';

let defaultMasker: PiiMasker | undefined;
const masker = (options?: PiiMaskerOptions): PiiMasker =>
  options ? new PiiMasker(options) : (defaultMasker ??= new PiiMasker());

/** Creates a reusable masker. Prefer this over the one-off helpers when you pass options. */
export const createPiiMasker = (options?: PiiMaskerOptions): PiiMasker => new PiiMasker(options);

/** Finds personal data in a string. */
export const detectPii = (text: string, options?: PiiMaskerOptions): PiiMatch[] => masker(options).detect(text);

/** Masks personal data in a string. */
export const maskText = (text: string, options?: PiiMaskerOptions): string => masker(options).maskText(text);

/** Returns a masked deep copy of an object, array, Map or Set. */
export const maskObject = <T>(value: T, options?: PiiMaskerOptions): T => masker(options).maskObject(value);

/** Masks a string or any nested value. */
export const maskPii = <T>(value: T, options?: PiiMaskerOptions): T => masker(options).mask(value);

/** Lists personal data in any value without masking it. */
export const scanPii = (value: unknown, options?: PiiMaskerOptions): PiiFinding[] => masker(options).scan(value);

/** True if the value contains personal data. */
export const containsPii = (value: unknown, options?: PiiMaskerOptions): boolean => masker(options).containsPii(value);
