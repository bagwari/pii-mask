import type { KeyRule, PiiType } from './types.js';

/** Lower-cases a field name and drops everything but letters and digits: `First_Name` → `firstname`. */
export const normalizeKey = (key: string): string => key.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Field-name rules for object mode, checked in order against the normalised key.
 * More specific rules come first (e.g. `emailaddress` must be EMAIL, not ADDRESS).
 */
export const DEFAULT_KEY_RULES: ReadonlyArray<readonly [RegExp, PiiType]> = [
  [/password|passwd|secret|apikey|accesstoken|refreshtoken|authtoken|privatekey|^(?:pwd|otp|cvv|cvc|mpin|tpin)$/, 'CREDENTIAL'],
  [/aadhaarvid|aadharvid|^vid$|virtualid/, 'AADHAAR_VID'],
  [/aadhaar|aadhar|adhaar|^uid$|^uidai/, 'AADHAAR'],
  [/^pan(?:card)?(?:no|num|number)?$/, 'PAN'],
  [/gstin|^gst(?:no|num|number)$/, 'GSTIN'],
  [/passport/, 'PASSPORT'],
  [/voterid|^epic(?:no|num|number)?$|electoral/, 'VOTER_ID'],
  [/drivinglicen[cs]e|^dl(?:no|num|number)$/, 'DRIVING_LICENCE'],
  [/vehicle(?:no|num|number|reg)|^rc(?:no|num|number)$|registrationplate|numberplate/, 'VEHICLE_REGISTRATION'],
  [/ifsc/, 'IFSC'],
  [/card(?:no|num|number)$|creditcard|debitcard/, 'CARD_NUMBER'],
  [/account(?:no|num|number)$|^ac(?:ct)?(?:no|num|number)$|bankaccount|^iban$/, 'BANK_ACCOUNT'],
  [/^upi|upiid|^vpa$|upihandle/, 'UPI_ID'],
  [/abhaaddress|healthaddress/, 'ABHA_ADDRESS'],
  [/abha|healthid/, 'ABHA_NUMBER'],
  [/e?mail(?:id|address)?$|^email/, 'EMAIL'],
  [/phone|mobile|msisdn|whatsapp|contactno|contactnumber|telephone|^tel$|landline|^fax/, 'PHONE'],
  [/^ip$|ipaddress|^(?:client|remote|user|source)ip$|^ipv[46]$/, 'IP_ADDRESS'],
  [/^dob$|dateofbirth|birthdate|^birthday$|^dateofbirth/, 'DATE_OF_BIRTH'],
  [/^(?:pin|pincode|postalcode|postcode|zip|zipcode)$/, 'PIN_CODE'],
  [/address|^addr(?:ess)?(?:line)?\d*$|^street|^houseno|^flatno|^landmark|^locality/, 'ADDRESS'],
  [
    /^(?:name|fullname|firstname|lastname|middlename|surname|givenname|familyname|legalname|displayname)$|(?:father|mother|spouse|husband|wife|guardian|nominee|customer|applicant|patient|holder|beneficiary|employee|student|contact)s?name$/,
    'NAME',
  ],
];

export function ruleForKey(key: string, overrides: ReadonlyMap<string, KeyRule>): KeyRule | undefined {
  const k = normalizeKey(key);
  if (overrides.has(k)) return overrides.get(k);
  for (const [re, type] of DEFAULT_KEY_RULES) if (re.test(k)) return type;
  return undefined;
}
