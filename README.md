# @manishb/pii-mask

Detect and mask personal data (PII) in strings, free text and nested objects, with a focus on identifiers that count as **personal data under India's Digital Personal Data Protection Act, 2023 (DPDP Act)** and the DPDP Rules, 2025.

- Zero runtime dependencies, TypeScript types included, ESM, Node.js 24+.
- Checksums where they exist (Aadhaar Verhoeff, GSTIN mod-36, card Luhn) to keep false positives down.
- Works on plain text, log lines, JSON payloads, deeply nested objects, arrays, `Map` and `Set`.
- Several masking styles: partial (`XXXX XXXX 1234`), full, labelled redaction, keyed hashing (pseudonymisation) or your own function.

> **Not legal advice.** This library helps you minimise and mask personal data. It does not by itself make a system DPDP-compliant. Regex-based detection of names and addresses in free text is heuristic: test it on your own data.

## Install

```sh
npm install @manishb/pii-mask
```

## Quick start

```ts
import { maskText, maskObject, detectPii } from '@manishb/pii-mask';

maskText('Aadhaar 2345 6789 0124, PAN ABCPE1234F, call +91 98765 43210');
// 'Aadhaar XXXX XXXX 0124, PAN XXXXXX234F, call +91 XXXXX X3210'

maskObject({
  customer: { firstName: 'Rahul', mobile: 9876543210, email: 'rahul@example.com' },
  notes: 'Paid via rahul@okaxis',
});
// {
//   customer: { firstName: 'RXXXX', mobile: 'XXXXXX3210', email: 'rXXXX@example.com' },
//   notes: 'Paid via rXXXX@okaxis'
// }

detectPii('Email a@b.co');
// [{ type: 'EMAIL', value: 'a@b.co', start: 6, end: 12, confidence: 0.95, detector: 'email' }]
```

For repeated use with options, create one masker and reuse it (patterns are compiled once):

```ts
import { createPiiMasker } from '@manishb/pii-mask';

const masker = createPiiMasker({
  strategy: 'redact',                // '[AADHAAR]', '[PHONE]', ...
  strategies: { EMAIL: 'partial' },  // per-type override
  exclude: ['IP_ADDRESS'],
});

logger.info(masker.mask(requestBody));
```

## What it detects

| Type | Example | How |
| --- | --- | --- |
| `AADHAAR` | `2345 6789 0124` | 12 digits, first digit 2–9, Verhoeff checksum |
| `AADHAAR_VID` | `9123 4567 8901 2345` | 16 digits, Verhoeff, needs "VID" nearby |
| `PAN` | `ABCPE1234F` | format + holder-type letter |
| `GSTIN` | `27AAPFU0939F1ZV` | format + state code + check character |
| `PHONE` | `+91 98765 43210`, `09876543210` | Indian mobile; landlines when "tel/phone" is nearby |
| `EMAIL` | `rahul@example.com` | |
| `UPI_ID` | `rahul@okaxis`, `9876543210@ybl` | handle@psp (no dot in the PSP) |
| `PASSPORT` | `K1234567` | Indian passport format (confidence higher with "passport" nearby) |
| `VOTER_ID` | `ABC1234567` | EPIC format |
| `DRIVING_LICENCE` | `MH14 20110062821` | state code + RTO + year + serial |
| `VEHICLE_REGISTRATION` | `MH 12 AB 1234`, `22 BH 1234 AA` | state code checked, Bharat series |
| `BANK_ACCOUNT` | `50100123456789` | 9–18 digits, needs "account/A/c/bank" nearby |
| `IFSC` | `SBIN0001234` | |
| `CARD_NUMBER` | `4111 1111 1111 1111` | 13–19 digits, Luhn |
| `ABHA_NUMBER` | `12-3456-7890-1234` | Ayushman Bharat Health Account number |
| `ABHA_ADDRESS` | `rahul.s@abdm` | |
| `IP_ADDRESS` | `203.0.113.42` | IPv4 |
| `DATE_OF_BIRTH` | `12/05/1990`, `3rd March 1988` | dates with "DOB/born/date of birth" nearby |
| `PIN_CODE` | `411001` | with "PIN/pincode/postal" nearby |
| `NAME` | `Mr. Anil Kumar`, `Name: Rahul Sharma`, `S/O Ramesh Kumar` | after honorifics and labels (heuristic) |
| `ADDRESS` | `Address: 12, MG Road, Pune` | after an address label (heuristic) |
| `CREDENTIAL` | `password: hunter2`, `OTP: 482913` | always fully redacted |

In **object mode**, field names are also used: `aadhaarNumber`, `pan`, `mobile`, `email`, `dob`, `firstName`, `fatherName`, `address`, `pincode`, `accountNumber`, `ifsc`, `upiId`, `password` and many more (see `DEFAULT_KEY_RULES`). Keys are compared after lower-casing and dropping punctuation, so `first_name`, `firstName` and `First-Name` are the same. When a key matches, the whole value is masked as that type; nested objects and arrays under it inherit the type (e.g. every field inside `address: {...}`).

## Masking strategies

| Strategy | `9876543210` | `rahul@example.com` |
| --- | --- | --- |
| `partial` (default) | `XXXXXX3210` | `rXXXX@example.com` |
| `full` | `XXXXXXXXXX` | `XXXXX@XXXXXXX.XXX` |
| `redact` | `[PHONE]` | `[EMAIL]` |
| `hash` | `[PHONE:1f3a…]` | `[EMAIL:9b2c…]` |
| `(ctx) => string` | your output | your output |

- `partial` keeps separators and at most a few trailing characters, never more than half the value: Aadhaar keeps the last 4 (UIDAI's masked-Aadhaar format), email and UPI keep the first letter and the domain, names keep initials, IFSC keeps the bank code, addresses and dates are fully masked. Change the counts with `visibleChars`.
- `hash` gives a stable pseudonym (HMAC-SHA256) so you can still join or count records without storing the identifier. It **requires `hashSecret`**: an unkeyed hash of a 12-digit Aadhaar or a 10-digit phone number can be reversed by brute force. Values are normalised first, so `98765 43210` and `+91-9876543210` give the same pseudonym. Keep the secret out of the data store.

## API

```ts
new PiiMasker(options?)        // or createPiiMasker(options?)
masker.detect(text)            // PiiMatch[]  non-overlapping, sorted
masker.maskText(text)          // string
masker.maskTextWithMatches(t)  // { masked, matches }
masker.maskObject(value)       // deep, masked copy (input is not changed)
masker.maskObjectWithFindings(value) // { masked, findings }
masker.scan(value)             // PiiFinding[] with paths, no masking
masker.mask(value)             // string or anything else
masker.containsPii(value)      // boolean
masker.maskAs(type, value)     // mask a value you already know the type of
```

One-off helpers use a shared default masker: `detectPii`, `maskText`, `maskObject`, `maskPii`, `scanPii`, `containsPii` (each takes optional options).

Validators are exported too: `isValidAadhaar`, `isValidAadhaarVid`, `isValidPan`, `isValidGstin`, `isValidIfsc`, `isValidIpv4`, `luhnValid`, `verhoeffValid`.

### Options

| Option | Default | Description |
| --- | --- | --- |
| `types` | all | Only detect these built-in types (custom detector types always run unless excluded). |
| `exclude` | `[]` | Never detect these types. |
| `strategy` | `'partial'` | Default strategy. |
| `strategies` | `{}` | Per-type strategy. |
| `maskChar` | `'X'` | Character used by `partial` and `full`. |
| `visibleChars` | see `DEFAULT_VISIBLE_CHARS` | Trailing characters `partial` keeps, per type. |
| `redactTemplate` | `'[{type}]'` | Text used by `redact`. |
| `hashSecret` / `hashLength` | — / `16` | Key and output length for `hash`. |
| `detectors` | `[]` | Your own detectors (see below). |
| `minConfidence` | `0.5` | Drop weaker matches. Raise to ~0.75 to require context for passport, voter ID and vehicle numbers. |
| `allow` | `[]` | Values never masked: strings (case-insensitive) or RegExps. |
| `maskByKey` | `true` | Use field names in object mode. |
| `keyRules` | `{}` | Add or override field rules: `{ custRef: 'CUSTOMER_REF', name: false }`. |
| `skipKeys` | `[]` | Fields left untouched. |
| `scanNumbers` | `true` | Scan integer values too (phones stored as numbers). A masked number becomes a string. |
| `maxDepth` | `64` | Deeper values are replaced with `[MAX_DEPTH]` rather than passed through. |

### Custom detectors

```ts
const masker = createPiiMasker({
  detectors: [
    {
      type: 'EMPLOYEE_ID',
      pattern: /EMP-\d{5}/,
      contextKeywords: ['employee', 'emp id'], // raise confidence when nearby
      contextRequired: false,
      validate: (value) => !value.endsWith('00000'),
      priority: 60, // wins over lower-priority overlapping matches
    },
  ],
  strategies: { EMPLOYEE_ID: 'redact' },
});
```

## Notes and limits

- **Names and addresses** in free text are found only after honorifics (`Mr`, `Mrs`, `Ms`, `Dr`, `Shri`, `Smt`, `Kumari` …) and labels (`Name:`, `Father's Name:`, `S/O`, `Address:` …). Unlabelled names in prose need an NER model; you can plug one in as a custom detector or by pre-processing.
- `name` as a bare object key is treated as a person's name. If your objects use `name` for products, pass `keyRules: { name: false }`.
- Sensitive categories such as health or financial details beyond the identifiers above (diagnoses, salaries …) are not inferred from text. Use `keyRules` to mark such fields.
- Masked numbers become strings in object mode, so the output type can differ from the input at those fields.
- Detection is synchronous and linear in input size; patterns are bounded to avoid catastrophic backtracking.

## Development

```sh
npm install
npm test          # vitest
npm run typecheck
npm run build     # emits dist/ with .d.ts
```

## License

MIT
