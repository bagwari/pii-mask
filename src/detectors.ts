import type { PiiDetector } from './types.js';
import {
  INDIAN_STATE_CODES,
  digitsOnly,
  isValidAadhaar,
  isValidAadhaarVid,
  isValidGstin,
  isValidIfsc,
  isValidIpv4,
  isValidPan,
  luhnValid,
} from './validators.js';

/** Not preceded by a letter or digit. */
const B = '(?<![A-Za-z0-9])';
/** Not followed by a letter or digit. */
const E = '(?![A-Za-z0-9])';

/** Case-insensitive version of a literal phrase, so it can sit next to case-sensitive parts. */
const ci = (phrase: string): string =>
  phrase
    .split(' ')
    .map((w) => w.replace(/[a-z]/gi, (c) => `[${c.toUpperCase()}${c.toLowerCase()}]`).replace(/[./']/g, (c) => `\\${c}`))
    .join('\\s+');

const anyOf = (...phrases: string[]): string => `(?:${phrases.map(ci).join('|')})`;

const MONTHS = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?';
/** One word of a person's name: `Rahul`, `D'Souza`, `Singh-Rathore`, or an initial like `R.` */
const NAME_WORD = "[A-Z](?:\\.|[a-z]*(?:['’-][A-Za-z][a-z]*)*)";
const HONORIFIC = '(?:Mr|Mrs|Ms|Miss|Mx|Dr|Shri|Shrimati|Smt|Sri|Kumari|Km)';
const PERSON_NAME = `(${NAME_WORD}(?:[ ]+${NAME_WORD}){0,4})`;

const stateOk = (code: string): boolean => INDIAN_STATE_CODES.has(code.slice(0, 2).toUpperCase());

/** The built-in detectors, in no particular order (overlaps are resolved by priority). */
export const BUILT_IN_DETECTORS: readonly PiiDetector[] = [
  {
    name: 'aadhaar',
    type: 'AADHAAR',
    // 12 digits, optionally grouped 4-4-4 with the same separator; first digit is never 0 or 1.
    pattern: new RegExp(`${B}[2-9]\\d{3}([ -]?)\\d{4}\\1\\d{4}${E}`),
    validate: isValidAadhaar,
    contextKeywords: ['aadhaar', 'aadhar', 'adhaar', 'uid', 'uidai'],
    confidence: 0.9,
    priority: 70,
  },
  {
    name: 'aadhaar-vid',
    type: 'AADHAAR_VID',
    pattern: new RegExp(`${B}\\d{4}([ -]?)\\d{4}\\1\\d{4}\\1\\d{4}${E}`),
    validate: isValidAadhaarVid,
    contextKeywords: ['vid', 'virtual id'],
    contextRequired: true,
    confidence: 0.8,
    priority: 75,
  },
  {
    name: 'pan',
    type: 'PAN',
    pattern: new RegExp(`${B}[A-Za-z]{5}\\d{4}[A-Za-z]${E}`),
    validate: isValidPan,
    contextKeywords: ['pan', 'permanent account', 'income tax'],
    confidence: 0.85,
    priority: 60,
  },
  {
    name: 'gstin',
    type: 'GSTIN',
    pattern: new RegExp(`${B}\\d{2}[A-Za-z]{5}\\d{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]${E}`),
    validate: isValidGstin,
    contextKeywords: ['gst', 'gstin'],
    confidence: 0.95,
    priority: 70,
  },
  {
    name: 'email',
    type: 'EMAIL',
    pattern: /(?<![A-Za-z0-9._%+-])[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,24}(?![A-Za-z0-9-])/,
    confidence: 0.95,
    priority: 80,
  },
  {
    name: 'abha-address',
    type: 'ABHA_ADDRESS',
    pattern: /(?<![A-Za-z0-9._-])[A-Za-z0-9][A-Za-z0-9._-]{2,}@(?:abdm|sbx)(?!\.?[A-Za-z0-9])/i,
    confidence: 0.95,
    priority: 85,
  },
  {
    name: 'upi',
    type: 'UPI_ID',
    // handle@psp where the PSP part has no dot (that would be an email).
    pattern: /(?<![A-Za-z0-9._-])[A-Za-z0-9][A-Za-z0-9._-]{1,255}@[A-Za-z][A-Za-z0-9]{1,63}(?!\.?[A-Za-z0-9@-])/,
    contextKeywords: ['upi', 'vpa', 'gpay', 'google pay', 'phonepe', 'paytm', 'bhim', 'pay to'],
    confidence: 0.85,
    priority: 75,
  },
  {
    name: 'phone-mobile',
    type: 'PHONE',
    // Indian mobile numbers: optional +91 / 0091 / 91 / 0 prefix, 10 digits starting 6-9.
    pattern: new RegExp(`(?<![A-Za-z0-9+])(?:(?:\\+|00)?91[ -]?|0)?[6-9]\\d{4}[ -]?\\d{5}${E}`),
    contextKeywords: ['phone', 'mobile', 'mob', 'cell', 'contact', 'call', 'whatsapp', 'tel', 'ph'],
    confidence: 0.85,
    priority: 50,
  },
  {
    name: 'phone-landline',
    type: 'PHONE',
    pattern: new RegExp(`(?<![A-Za-z0-9+])(?:(?:\\+|00)91[ -]?|0)\\d{2,4}[ -]?\\d{6,8}${E}`),
    validate: (v) => {
      const d = digitsOnly(v).replace(/^(?:0091|91|0)/, '');
      return d.length === 10;
    },
    contextKeywords: ['phone', 'tel', 'telephone', 'landline', 'ph', 'contact', 'fax', 'office'],
    contextRequired: true,
    confidence: 0.8,
    priority: 45,
  },
  {
    name: 'passport',
    type: 'PASSPORT',
    pattern: new RegExp(`${B}[A-PR-WY][1-9]\\d{5}[1-9]${E}`),
    contextKeywords: ['passport'],
    confidence: 0.65,
    priority: 55,
  },
  {
    name: 'voter-id',
    type: 'VOTER_ID',
    pattern: new RegExp(`${B}[A-Z]{3}\\d{7}${E}`),
    contextKeywords: ['voter', 'epic', 'election'],
    confidence: 0.65,
    priority: 55,
  },
  {
    name: 'driving-licence',
    type: 'DRIVING_LICENCE',
    // SS RR YYYY NNNNNNN: state, RTO, year of issue, serial.
    pattern: new RegExp(`${B}[A-Z]{2}[ -]?\\d{2}[ -]?(?:19|20)\\d{2}[ -]?\\d{7}${E}`),
    validate: (v) => {
      const compact = v.replace(/[ -]/g, '');
      const year = Number(compact.slice(4, 8));
      return stateOk(compact) && year >= 1950 && year <= new Date().getFullYear();
    },
    contextKeywords: ['licence', 'license', 'dl', 'driving'],
    confidence: 0.85,
    priority: 65,
  },
  {
    name: 'vehicle-registration',
    type: 'VEHICLE_REGISTRATION',
    pattern: new RegExp(`${B}[A-Z]{2}[ -]?\\d{1,2}[ -]?[A-Z]{1,3}[ -]?\\d{4}${E}`),
    validate: stateOk,
    contextKeywords: ['vehicle', 'registration', 'reg', 'car', 'bike', 'rc'],
    confidence: 0.7,
    priority: 55,
  },
  {
    name: 'vehicle-registration-bh',
    type: 'VEHICLE_REGISTRATION',
    // Bharat series: YY BH NNNN XX
    pattern: new RegExp(`${B}\\d{2}[ -]?BH[ -]?\\d{4}[ -]?[A-Z]{1,2}${E}`),
    confidence: 0.85,
    priority: 55,
  },
  {
    name: 'card-number',
    type: 'CARD_NUMBER',
    pattern: new RegExp(`${B}\\d(?:[ -]?\\d){12,18}${E}`),
    validate: (v) => {
      const d = digitsOnly(v);
      return d.length >= 13 && d.length <= 19 && !/^(\d)\1+$/.test(d) && luhnValid(d);
    },
    contextKeywords: ['card', 'credit', 'debit', 'visa', 'mastercard', 'rupay', 'amex'],
    confidence: 0.85,
    priority: 60,
  },
  {
    name: 'bank-account',
    type: 'BANK_ACCOUNT',
    pattern: new RegExp(`${B}\\d{9,18}${E}`),
    contextKeywords: ['account', 'a/c', 'acct', 'acc', 'ac no', 'bank', 'savings'],
    contextRequired: true,
    confidence: 0.8,
    priority: 66,
  },
  {
    name: 'ifsc',
    type: 'IFSC',
    pattern: new RegExp(`${B}[A-Za-z]{4}0[A-Za-z0-9]{6}${E}`),
    validate: isValidIfsc,
    contextKeywords: ['ifsc', 'branch', 'bank'],
    confidence: 0.75,
    priority: 55,
  },
  {
    name: 'abha-number',
    type: 'ABHA_NUMBER',
    pattern: new RegExp(`${B}\\d{2}-\\d{4}-\\d{4}-\\d{4}${E}`),
    contextKeywords: ['abha', 'health id', 'health account'],
    confidence: 0.85,
    priority: 70,
  },
  {
    name: 'abha-number-plain',
    type: 'ABHA_NUMBER',
    pattern: new RegExp(`${B}\\d{14}${E}`),
    contextKeywords: ['abha', 'health id', 'health account'],
    contextRequired: true,
    confidence: 0.8,
    priority: 70,
  },
  {
    name: 'ipv4',
    type: 'IP_ADDRESS',
    pattern: /(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?!\.?\d)/,
    validate: isValidIpv4,
    contextKeywords: ['ip', 'address', 'host', 'client'],
    confidence: 0.7,
    priority: 50,
  },
  {
    name: 'date-of-birth',
    type: 'DATE_OF_BIRTH',
    pattern: new RegExp(
      `${B}(?:\\d{1,2}[/.-]\\d{1,2}[/.-](?:19|20)\\d{2}|(?:19|20)\\d{2}[/.-]\\d{1,2}[/.-]\\d{1,2}|\\d{1,2}(?:st|nd|rd|th)?[ -]${MONTHS}[ ,-]+(?:19|20)\\d{2}|${MONTHS} \\d{1,2}(?:st|nd|rd|th)?,? (?:19|20)\\d{2})${E}`,
    ),
    contextKeywords: ['dob', 'd.o.b', 'date of birth', 'birth', 'born', 'birthday', 'जन्म'],
    contextRequired: true,
    contextWindow: 30,
    confidence: 0.85,
    priority: 60,
  },
  {
    name: 'pin-code',
    type: 'PIN_CODE',
    pattern: new RegExp(`${B}[1-9]\\d{2} ?\\d{3}${E}`),
    contextKeywords: ['pin', 'pincode', 'pin code', 'postal', 'zip'],
    contextRequired: true,
    contextWindow: 20,
    confidence: 0.8,
    priority: 45,
  },
  {
    name: 'name-honorific',
    type: 'NAME',
    pattern: new RegExp(`(?<![A-Za-z])${HONORIFIC}\\.?[ ]+${PERSON_NAME}`),
    valueGroup: 1,
    confidence: 0.7,
    priority: 40,
  },
  {
    name: 'name-label',
    type: 'NAME',
    pattern: new RegExp(
      `(?<![A-Za-z])(?:${anyOf('name', 'applicant', 'nominee', 'account holder', 'patient', 'guardian')}[ \\t]*[:=-][ \\t]*|${anyOf('my name is', 's/o', 'd/o', 'w/o', 'c/o', 'son of', 'daughter of', 'wife of')}[ \\t]*:?[ \\t]*)(?:${HONORIFIC}\\.?[ ]+)?${PERSON_NAME}`,
    ),
    valueGroup: 1,
    confidence: 0.75,
    priority: 40,
  },
  {
    name: 'address-label',
    type: 'ADDRESS',
    pattern: new RegExp(
      `(?<![A-Za-z])(?:${anyOf('address', 'addr.', 'addr')}[ \\t]*[:=-]|${anyOf('residing at', 'resident of', 'r/o')}[ \\t]*:?)[ \\t]*([A-Za-z0-9#][^\\n]{4,200}?)(?=[ \\t]*(?:[,;|][ \\t]*)?(?:[A-Za-z][A-Za-z'’ ]{1,24}[ \\t]*:|\\n|$))`,
    ),
    valueGroup: 1,
    confidence: 0.75,
    priority: 90,
  },
  {
    name: 'credential',
    type: 'CREDENTIAL',
    pattern: new RegExp(`(?<![A-Za-z])${anyOf('password', 'passwd', 'pwd', 'otp', 'cvv', 'mpin', 'api key', 'apikey', 'api_key', 'secret', 'access token')}[ \\t]*(?:is[ \\t]*)?[:=][ \\t]*(\\S*[^\\s,;.])`),
    valueGroup: 1,
    confidence: 0.85,
    priority: 95,
  },
];
