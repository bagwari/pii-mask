# @manishb/pii-mask

[![npm](https://img.shields.io/npm/v/@manishb/pii-mask)](https://www.npmjs.com/package/@manishb/pii-mask)
[![node](https://img.shields.io/node/v/@manishb/pii-mask)](https://nodejs.org)
[![CI](https://github.com/GITHUB_OWNER/GITHUB_REPO/actions/workflows/ci.yml/badge.svg)](https://github.com/GITHUB_OWNER/GITHUB_REPO/actions/workflows/ci.yml)
[![coverage](https://raw.githubusercontent.com/GITHUB_OWNER/GITHUB_REPO/main/.github/badges/coverage.svg)](https://github.com/GITHUB_OWNER/GITHUB_REPO/actions/workflows/ci.yml)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![license](https://img.shields.io/npm/l/@manishb/pii-mask)](./LICENSE)

Detect and mask personal data (PII) in strings, logs, JSON and nested objects, with a focus on identifiers that count as **personal data under India's Digital Personal Data Protection Act, 2023 (DPDP Act)**: Aadhaar, PAN, phone, email, UPI, GSTIN, passport, voter ID, driving licence, bank account, card, ABHA, names, addresses and more.

- **Zero runtime dependencies.** TypeScript types included. Node.js 24+.
- **Accurate:** checksums where they exist (Aadhaar Verhoeff, GSTIN, card Luhn), context keywords and confidence scores.
- **Everywhere data hides:** plain text, nested objects, arrays, `Map`, `Set`, `Error`s, and **JSON inside strings**, including the escaped JSON in CloudWatch and API Gateway logs.
- **Mask your way:** partial (`XXXX XXXX 1234`), full, labelled (`[AADHAAR]`), keyed hash, or **reversible** encryption or tokenization with `unmask`.
- **Drop-in:** one-line plugins for pino, winston, Express and Fastify, a streaming mode and a `pii-mask` CLI for large log files.

> **Not legal advice.** This library helps you minimise and protect personal data. It does not by itself make a system DPDP-compliant. Name and address detection is heuristic: test it on your own data.

## Contents

1. [Install](#install)
2. [Quick start](#quick-start)
3. [Core usage](#core-usage): strings, objects, finding PII, configuration, masking styles, choosing types, object fields, custom detectors, validators
4. [Logs and JSON inside strings](#logs-and-json-inside-strings)
5. [Names and addresses without labels (dictionaries)](#names-and-addresses-without-labels-dictionaries)
6. [Reversible masking and unmask](#reversible-masking-and-unmask)
7. [Logger and framework plugins](#logger-and-framework-plugins): pino, winston, Express, Fastify
8. [Large files: streaming and CLI](#large-files-streaming-and-cli)
9. [Performance](#performance)
10. [DPDP mapping](#dpdp-mapping)
11. [What it detects](#what-it-detects)
12. [Reference](#reference): API, options, entry points
13. [Trust and security](#trust-and-security)
14. [Notes and limits](#notes-and-limits)

## Install

```sh
npm install @manishb/pii-mask
```

Requires Node.js 24 or later. The package is ESM, and `require()` also works on Node 24. The plugins don't add dependencies: they use the pino, winston, Express or Fastify you already have.

## Quick start

```ts
import { maskText, maskObject } from '@manishb/pii-mask';

maskText('Aadhaar 2345 6789 0124, PAN ABCPE1234F, call +91 90000 00001');
// → 'Aadhaar XXXX XXXX 0124, PAN XXXXXX234F, call +91 XXXXX X0001'

maskObject({
  customer: { firstName: 'John', mobile: 9000000001, email: 'john@example.com' },
  notes: 'Paid via john@okaxis',
});
// → { customer: { firstName: 'JXXX', mobile: 'XXXXXX0001', email: 'jXXX@example.com' },
//     notes: 'Paid via jXXX@okaxis' }
```

## Core usage

### Mask a string or free text

```ts
import { maskText } from '@manishb/pii-mask';

maskText('Mail john.doe@example.com or pay john@okaxis');
// → 'Mail jXXX.XXX@example.com or pay jXXX@okaxis'

maskText('Name: John Doe\nDOB: 01/01/1990\nAddress: 221B, Test Road, Pune');
// → 'Name: JXXX DXX\nDOB: XX/XX/XXXX\nAddress: XXXX, XXXX XXXX, XXXX'
```

Text with no personal data comes back unchanged.

### Mask an object (JSON, API payloads, DB rows)

`maskObject` returns a masked **deep copy**, and the original is never modified. It walks nested objects, arrays, `Map`, `Set` and `Error` at any depth, and uses two signals:

1. **Field names**: `aadhaarNumber`, `pan`, `mobile`, `email`, `dob`, `firstName`, `address`, `accountNumber`, `password` … mask the whole value.
2. **Content**: any other string (or integer) is scanned like free text.

```ts
import { maskObject } from '@manishb/pii-mask';

maskObject({
  id: 1042,
  customer: {
    firstName: 'John',
    mobile: 9000000001, // numbers are handled too
    address: { line1: '12 MG Road', city: 'Pune', pincode: '411001' },
  },
  notes: 'Customer shared PAN ABCPE1234F on call',
  items: [{ sku: 'KET-01', qty: 2 }],
});
// → { id: 1042,
//     customer: { firstName: 'JXXX', mobile: 'XXXXXX0001',
//                 address: { line1: 'XX XX XXXX', city: 'XXXX', pincode: 'XXXXXX' } },
//     notes: 'Customer shared PAN XXXXXX234F on call',
//     items: [{ sku: 'KET-01', qty: 2 }] }
```

`maskPii(value)` accepts either a string or an object.

### Find PII without masking it

```ts
import { detectPii, scanPii, containsPii } from '@manishb/pii-mask';

detectPii('Email a@b.co, call 9000000001');
// [ { type: 'EMAIL', value: 'a@b.co', start: 6, end: 12, confidence: 0.95, detector: 'email' },
//   { type: 'PHONE', value: '9000000001', start: 19, end: 29, confidence: 1, detector: 'phone-mobile' } ]

scanPii({ user: { email: 'a@b.co', bio: 'PAN ABCPE1234F' } });
// [ { type: 'EMAIL', path: ['user', 'email'], source: 'key', ... },
//   { type: 'PAN', path: ['user', 'bio'], source: 'content', start: 4, end: 14, ... } ]

containsPii({ note: 'call me on 9000000001' }); // → true
```

The `value` in results is the raw personal data, so don't log it.

### Create a configured masker and reuse it

The one-off helpers use default settings. To use your own settings, create a masker once (its patterns are compiled in the constructor) and reuse it:

```ts
import { createPiiMasker } from '@manishb/pii-mask';

export const masker = createPiiMasker({
  strategy: 'redact',
  strategies: { EMAIL: 'partial' },
  exclude: ['IP_ADDRESS'],
});

masker.maskText('PAN ABCPE1234F, mail a@b.co, ip 10.0.0.1');
// → 'PAN [PAN], mail X@b.co, ip 10.0.0.1'
```

`createPiiMasker(options)` and `new PiiMasker(options)` are the same.

### Choose how values are masked

| Strategy | `9000000001` | `john@example.com` | Reversible |
| --- | --- | --- | --- |
| `'partial'` (default) | `XXXXXX0001` | `jXXX@example.com` | no |
| `'full'` | `XXXXXXXXXX` | `XXXX@XXXXXXX.XXX` | no |
| `'redact'` | `[PHONE]` | `[EMAIL]` | no |
| `'hash'` | `[PHONE:1f3a9c…]` | `[EMAIL:9b2c4e…]` | no (stable pseudonym) |
| `'encrypt'` | `[PHONE:e1:k1:Xq3…]` | `[EMAIL:e1:k1:9Lp…]` | yes, with the key |
| `'tokenize'` | `[PHONE:t1:fQ2…]` | `[EMAIL:t1:Zr8…]` | yes, with the vault |
| `(ctx) => string` | anything you return | anything you return | up to you |

```ts
createPiiMasker({ strategy: 'full' });                     // one strategy for everything
createPiiMasker({
  strategy: 'redact',
  strategies: { PHONE: 'partial', PAN: ({ value }) => `${value.slice(0, 2)}********` },
});
createPiiMasker({ maskChar: '*', visibleChars: { AADHAAR: 4, PHONE: 2 }, redactTemplate: '<{type} removed>' });
```

- **`partial`** keeps separators in place and never reveals more than half of a value. Aadhaar, phone, PAN, bank account and card keep the last 4 digits (the UIDAI masked-Aadhaar style). Email and UPI keep the first letter and the domain, names keep initials, and IFSC keeps the bank code. Addresses, dates and PIN codes are fully masked. Passwords and OTPs are always replaced with `[CREDENTIAL]`.
- **`hash`** gives a stable HMAC pseudonym, so you can join or count records without keeping the identifier. It **needs `hashSecret`**, because a plain hash of a 12-digit Aadhaar or a 10-digit phone number can be reversed by trying every number. Values are normalised first, so `90000 00001` and `+91-9000000001` give the same token.
- **`encrypt`** and **`tokenize`** can be undone; see [Reversible masking](#reversible-masking-and-unmask).

### Pick which types to detect

```ts
createPiiMasker({ types: ['AADHAAR', 'PAN', 'PHONE', 'EMAIL'] }); // only these
createPiiMasker({ exclude: ['IP_ADDRESS', 'NAME'] });              // all but these
createPiiMasker({ allow: ['support@acme.in', /@acme\.in$/] });      // never mask these values
createPiiMasker({ minConfidence: 0.75 });                           // stricter matching
```

Every match has a `confidence` between 0 and 1. It goes up when a keyword such as "passport" or "PAN" appears just before the value. With `minConfidence: 0.75`, passport, voter ID and vehicle numbers are masked only when such a keyword is nearby, which cuts false positives on things like order IDs.

### Control object fields

```ts
createPiiMasker({
  keyRules: { custRef: 'CUSTOMER_REF', name: false }, // add rules, or turn built-in ones off with false
  strategies: { CUSTOMER_REF: 'redact' },
  skipKeys: ['traceId', 'requestId'],                 // leave these fields exactly as they are
  maskByKey: true,                                    // false: content detection only
  scanNumbers: true,                                  // also check integers (phones stored as numbers)
  maxDepth: 64,                                       // deeper values become '[MAX_DEPTH]' instead of leaking
});
```

- Keys are compared without case or punctuation, so `custRef`, `cust_ref` and `Cust-Ref` are the same key. The built-in rules are exported as `DEFAULT_KEY_RULES`.
- A matching field masks its whole value. Objects and arrays under it are masked too, so everything inside `address: { … }` is treated as an address.
- A bare `name` field is treated as a person's name. If your data uses `name` for products, pass `keyRules: { name: false }`.
- A masked number becomes a masked string. `Date`s are kept, except under date-of-birth fields, where they are masked. `Error`s keep their class, and their message and stack are masked. Circular and shared references are preserved.
- `masker.maskObjectWithFindings(value)` returns `{ masked, findings }` in one pass.

### Add your own detectors

```ts
const masker = createPiiMasker({
  detectors: [
    {
      type: 'EMPLOYEE_ID',
      pattern: /EMP-\d{5}/,                    // g and d flags are added for you
      contextKeywords: ['employee', 'emp id'], // raise confidence when nearby
      contextRequired: false,                  // true: only match with a keyword nearby
      validate: (value) => !value.endsWith('00000'),
      confidence: 0.8,
      priority: 60,                            // wins over lower-priority overlapping matches
    },
    { type: 'ROLL_NO', pattern: /Roll No[:.]?\s*(\d{6})/i, valueGroup: 1 }, // mask only the capture group
  ],
  strategies: { EMPLOYEE_ID: 'redact' },
});

masker.maskText('employee EMP-12345, Roll No: 123456');
// → 'employee [EMPLOYEE_ID], Roll No: XXXXXX'
```

If you already know what a value is, skip detection with `masker.maskAs('PAN', 'ABCPE1234F')`.

### Validate identifiers

```ts
import { isValidAadhaar, isValidPan, isValidGstin, isValidIfsc, luhnValid } from '@manishb/pii-mask';

isValidAadhaar('2345 6789 0124'); // true (Verhoeff checksum)
isValidPan('ABCPE1234F');         // true
isValidGstin('27AAPFU0939F1ZV');  // true (check character)
isValidIfsc('SBIN0001234');       // true
luhnValid('4111111111111111');    // true
```

Also: `isValidAadhaarVid`, `isValidIpv4`, `verhoeffValid`.

## Logs and JSON inside strings

Logs often carry JSON as a string: a request body in a log line, or a whole JSON event string-escaped inside a CloudWatch or API Gateway record. Field names like `"name"` are lost on plain text scanning, so the masker finds JSON objects and arrays inside strings, parses them, masks them like objects (field names included), and writes them back in the same style. This is on by default.

```ts
maskText('INFO body: {"name":"John Doe","phone":"9000000001","city":"Pune"}');
// → 'INFO body: {"name":"JXXX DXX","phone":"XXXXXX0001","city":"Pune"}'

// CloudWatch-style escaped JSON stays escaped:
maskText(String.raw`{"message":"{\"user\":{\"firstName\":\"Jane\",\"pan\":\"ABCPE1234F\"}}"}`);
// → {"message":"{\"user\":{\"firstName\":\"JXXX\",\"pan\":\"XXXXXX234F\"}}"}

maskObject({ body: '{"aadhaar":"234567890124"}' });
// → { body: '{"aadhaar":"XXXXXXXX0124"}' }
```

- It works at any depth, including JSON inside JSON strings inside JSON.
- Segments without personal data are left byte for byte, and masked segments are written back compactly.
- In findings, paths go through the JSON with a `'<json>'` step, for example `['body', '<json>', 'user', 'email']`. In `maskTextWithMatches`, a match inside JSON has the `start` and `end` of the whole JSON segment.
- Turn it off with `jsonInStrings: false`.

## Names and addresses without labels (dictionaries)

By default, names are found only after a title (`Mr.`, `Smt.`, `Dr.` …) or a label (`Name:`, `S/O` …), and addresses only after `Address:`. To also catch them in ordinary sentences, add the opt-in dictionary detectors. They use lists of common Indian first names, surnames, cities, states and street words:

```ts
import { createPiiMasker } from '@manishb/pii-mask';
import { indianDictionaryDetectors } from '@manishb/pii-mask/dictionaries';

// The built-in lists hold common Indian names. The examples below add dummy names (John, Jane, Doe, Roe)
// so the output is easy to follow; with real data you'd usually call indianDictionaryDetectors() with no options.
const masker = createPiiMasker({
  detectors: indianDictionaryDetectors({ firstNames: ['John', 'Jane'], surnames: ['Doe', 'Roe'] }),
});

masker.maskText('Spoke to John Doe today');        // → 'Spoke to JXXX DXX today'
masker.maskText('spoke to john doe today');        // → 'spoke to jXXX dXX today'
masker.maskText('Testuser Roe approved it');       // → 'TXXXXXXX RXX approved it'
masker.maskText('Deliver to Flat 1A, Sample Apartments, Test Road, Mumbai 400001');
// → 'Deliver to XXXX XX, XXXXXX XXXXXXXXXX, XXXX XXXX, XXXXXX XXXXXX'
masker.maskText('Meet at Jane Hospital');          // unchanged: "Hospital" is not a surname
```

How it decides:

| Pattern | Example | Confidence |
| --- | --- | --- |
| known first name + known surname, any case | `john doe`, `John K Doe` | 0.9 |
| capitalised word + known surname | `Testuser Doe` | 0.7 |
| known first name + 1–2 capitalised words | `Jane Samplename` | 0.65 |
| street word (Road, Marg, Nagar, Sector …) followed by a city or PIN code | `12 Test Road, Pune` | 0.75 |

Words that often follow a first name but aren't surnames (Hospital, Mandir, Bank, cities, weekdays and so on) stop a match. To tune it:

```ts
indianDictionaryDetectors({
  firstNames: ['John'], surnames: ['Doe'], cities: ['Testville'], stopwords: ['Clinic'], // added to the built-in lists
  replace: false,   // true: use only your lists
  names: true,      // false: no name detectors
  addresses: true,  // false: no address detector
});
```

The lists are exported (`INDIAN_FIRST_NAMES`, `INDIAN_SURNAMES`, `INDIAN_CITIES`, `INDIAN_STATES`, `STREET_WORDS`, `NAME_STOPWORDS`). They live in a separate entry point, so they add nothing to your bundle unless you import them.

## Reversible masking and unmask

`partial`, `full`, `redact` and `hash` are one-way. If an authorised process later needs the original values, for example to send a notice, settle a dispute or answer a data principal's request, use a reversible strategy:

| | `'encrypt'` | `'tokenize'` |
| --- | --- | --- |
| Token | `[PAN:e1:k1:<ciphertext>]` | `[PAN:t1:<id>]` |
| Where the value lives | inside the token, AES-256-GCM encrypted | in a token vault you provide |
| Needs | a 32-byte key | a `TokenVault` (an in-memory one is included) |
| Erasure | rotate or destroy the key | delete the person's tokens from the vault |
| Best for | stateless services, logs, queues | short tokens, per-person deletion |

`unmask` restores exactly what was masked, including spacing. Numbers, bigints and `Date`s come back as their original types. Passwords and OTPs (`CREDENTIAL`) are always redacted and can never be unmasked.

### Encrypt

```ts
import { createPiiMasker, generateEncryptionKey } from '@manishb/pii-mask';

// generateEncryptionKey() → a base64 key. Keep it in a secret manager. A Buffer or 64 hex characters also work.
const masker = createPiiMasker({ strategy: 'encrypt', encryption: { key: process.env.PII_KEY! } });

const masked = masker.maskText('PAN ABCPE1234F, call 9000000001');
// → 'PAN [PAN:e1:k1:pQ…], call [PHONE:e1:k1:Zx…]'
masker.unmaskText(masked);              // → 'PAN ABCPE1234F, call 9000000001'
masker.unmask(masker.mask(order));      // → a copy equal to order
```

```ts
encryption: {
  key: process.env.PII_KEY_V2!,
  keyId: 'v2',                                   // written into each token (default 'k1')
  previousKeys: { v1: process.env.PII_KEY_V1! }, // old tokens still unmask after a rotation
  deterministic: false,                          // true: same value → same token (joinable, but shows which rows match)
}
```

Tokens are authenticated. An altered token, a token whose type label was edited, or a token made with an unknown key is left as it is, or throws with `{ strict: true }`.

### Tokenize

```ts
import { createPiiMasker, InMemoryTokenVault } from '@manishb/pii-mask';

const vault = new InMemoryTokenVault();
const masker = createPiiMasker({ strategy: 'tokenize', tokenVault: vault });

const masked = masker.maskText('mail john@example.com'); // → 'mail [EMAIL:t1:Qm9…]'
masker.unmaskText(masked);                                // → 'mail john@example.com'
vault.forget('EMAIL', 'john@example.com');               // erasure: those tokens can no longer be unmasked
```

`InMemoryTokenVault` lives in process memory, which makes it suitable for tests, scripts and single jobs. You can save it with `JSON.stringify(vault)` and load it with `InMemoryTokenVault.fromJSON(...)`, but that data is raw PII, so store it encrypted. For production, implement the two-method interface over your own store:

```ts
import type { TokenVault, TokenRecord } from '@manishb/pii-mask';

const vault: TokenVault = {
  tokenize: (record: TokenRecord) => myStore.put(record), // returns an id: letters, digits, _ or -
  detokenize: (id: string) => myStore.get(id),
};
```

Both methods are synchronous, because masking is synchronous. To back the vault with Redis or a database, keep a local cache that the methods read and write, and persist the cache in the background.

### Unmask options

```ts
masker.unmask(value);                      // a string or any object
masker.unmask(value, { types: ['PAN'] });  // restore only some types
masker.unmask(value, { strict: true });    // throw if a token can't be restored
unmaskPii(value, { encryption: { key } }); // one-off: pass the same options used to mask
```

You can mix strategies, for example `strategies: { AADHAAR: 'encrypt' }` with `partial` for everything else. `unmask` restores only the reversible tokens and leaves the rest alone.

## Logger and framework plugins

Each plugin has its own entry point and uses your installed library (an optional peer dependency), so the core stays dependency-free. Every plugin accepts a masker or masker options.

### pino

```ts
import pino from 'pino';
import { withPiiMasking } from '@manishb/pii-mask/pino';

const logger = pino(withPiiMasking({ level: 'info' }));            // or withPiiMasking(opts, { strategy: 'redact' })

logger.info({ user: { phone: '9000000001' } }, 'login for john@example.com');
// {"level":30,...,"user":{"phone":"XXXXXX0001"},"msg":"login for jXXX@example.com"}
```

The plugin masks each finished JSON line just before it is written, through pino's `hooks.streamWrite`. That covers messages, merged objects, `%s` arguments, errors and child-logger bindings. It needs pino 8.14 or later. `piiMaskPino(masker)` returns only the hook, if you'd rather merge it yourself.

### winston

```ts
import winston from 'winston';
import { piiMaskFormat } from '@manishb/pii-mask/winston';

const logger = winston.createLogger({
  format: winston.format.combine(piiMaskFormat(), winston.format.json()), // put it first
  transports: [new winston.transports.Console()],
});
```

### Express

```ts
import express from 'express';
import { piiMaskExpress } from '@manishb/pii-mask/express';

app.use(express.json(), piiMaskExpress({ log: (entry) => logger.info(entry) }));

app.post('/kyc', (req, res) => {
  audit.write(req.pii.body); // masked copy; req.body is untouched
});
// log entry: { method: 'POST', url: '/kyc?mobile=XXXXXX0001', status: 200, durationMs: 4.2, body: {...masked} }
```

### Fastify

```ts
import Fastify from 'fastify';
import { piiMaskFastify } from '@manishb/pii-mask/fastify';

const app = Fastify();
await app.register(piiMaskFastify, { log: (entry) => app.log.info(entry) });
// request.pii.body / .query / .params / .url are masked copies
```

Options for Express and Fastify:

| Option | Default | Effect |
| --- | --- | --- |
| `masker` | default masker | A `PiiMasker` or masker options. |
| `log` | none | Called after each response with `{ method, url, status, durationMs, body?, query?, headers? }`, all masked. |
| `logHeaders` | none | Request headers to include, masked, in the log entry. |
| `replaceBody` | `false` | Replace the request body with its masked copy before your handlers run. |
| `maskResponse` | `false` | Mask JSON responses before they are sent. |

`req.pii` (or `request.pii`) is computed on first access, so it costs nothing on routes that don't use it.

## Large files: streaming and CLI

```ts
import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createMaskStream, maskFile } from '@manishb/pii-mask/stream';

await pipeline(createReadStream('app.log'), createMaskStream(), createWriteStream('app.masked.log'));
await maskFile('app.log', 'app.masked.log', { strategy: 'redact' }); // same thing
```

The stream masks line by line. It keeps `\n` and `\r\n` endings, handles UTF-8 that is split across chunks, and keeps memory flat for files of any size. Lines longer than `maxLineLength` (default 1,000,000 characters) are masked in pieces. Pass `{ mode: 'unmask' }` to restore an encrypted file.

The same thing from the command line:

```sh
npx pii-mask app.log > app.masked.log
cat app.log | npx pii-mask --strategy redact --exclude IP_ADDRESS
npx pii-mask --dictionaries --types NAME,ADDRESS,PHONE support-chats.txt -o masked.txt
PII_KEY=... npx pii-mask -s encrypt --key-env PII_KEY in.log -o out.log
PII_KEY=... npx pii-mask --unmask --key-env PII_KEY out.log
```

Run `npx pii-mask --help` for all flags. Secrets are read from environment variables, never from the command line.

## Performance

Before running any detectors, the masker makes **one combined pass** over the text with all patterns joined into a single regular expression. If nothing could match, it returns right away. Most log lines hold no personal data, so this is the common path. The result is identical to running every detector, and the test suite checks that.

Measured on Node 24 on a cloud VM, with 100,000 log lines (5.2 MB, 15% of lines containing PII):

| Workload | Throughput |
| --- | --- |
| `maskText`, combined pre-pass (default) | ~277,000 lines/s (14 MB/s) |
| `maskText`, pre-pass off (`prefilter: false`) | ~95,000 lines/s (5 MB/s) |
| `maskText` with dictionary detectors | ~177,000 lines/s (9 MB/s) |
| `createMaskStream` | ~247,000 lines/s (13 MB/s) |
| `maskObject`, 30-field order payload | ~22,000 objects/s |

Run it on your machine with `npm run bench` (set `BENCH_LINES` to change the size). Patterns are bounded to avoid catastrophic backtracking.

## DPDP mapping

This shows where the data this library handles sits under the DPDP Act, 2023 and the DPDP Rules, 2025, and which strategy fits. It is a starting point for your own assessment, not legal advice.

| Data | Types | Where it sits | Suggested handling |
| --- | --- | --- | --- |
| Anything that identifies a person: name, phone, email, address, DOB, PIN code, IP | `NAME`, `PHONE`, `EMAIL`, `ADDRESS`, `DATE_OF_BIRTH`, `PIN_CODE`, `IP_ADDRESS` | "Personal data", s.2(t). The data fiduciary must protect it with reasonable security safeguards, s.8(5). Rule 6(1)(a) names encryption, obfuscation, masking and virtual tokens as such measures. | `partial` or `redact` in logs and analytics; `encrypt` or `tokenize` where originals are needed later |
| Aadhaar number, Virtual ID | `AADHAAR`, `AADHAAR_VID` | Personal data under the DPDP Act. The Aadhaar Act, 2016 (s.29) and UIDAI rules also apply: show only the last 4 digits, and store full numbers only in an Aadhaar Data Vault behind reference tokens. | `partial` (last 4) for display; `tokenize` with a vault for storage |
| PAN, GSTIN, bank account, IFSC, UPI ID, card number | `PAN`, `GSTIN`, `BANK_ACCOUNT`, `IFSC`, `UPI_ID`, `CARD_NUMBER` | Personal data, s.2(t), protected under s.8(5). Card data is also covered by RBI card tokenisation rules and PCI DSS (show at most the last 4 digits). | `partial`; `tokenize` or `encrypt` for payment and KYC workflows |
| Passport, voter ID, driving licence, vehicle number | `PASSPORT`, `VOTER_ID`, `DRIVING_LICENCE`, `VEHICLE_REGISTRATION` | Personal data (government identifiers), protected under s.8(5) | `partial` or `redact` |
| Health identifiers | `ABHA_NUMBER`, `ABHA_ADDRESS` | Personal data, also governed by ABDM's health data policies | `redact` or `tokenize` |
| Passwords, OTPs, API keys | `CREDENTIAL` | Security safeguards, s.8(5) | always redacted, never reversible |
| Logs | all | Rule 6(1)(c) and (e) expect access logs and their retention for one year. Masking before logging means retained logs don't hold raw personal data. | logger plugins, `createMaskStream`, CLI |
| Erasure requests and withdrawn consent | all | Erase personal data when consent is withdrawn or the purpose is served, s.8(7), and on request, s.12(3) | `tokenize` with `vault.forget(...)`, or `encrypt` with key rotation and destruction |
| Personal data breach | all | The Board and each affected data principal must be informed, s.8(6) | masked or encrypted data limits what a breach exposes; notification duties still apply |
| Children's data | (not detectable from text) | Needs verifiable parental consent, s.9 | mark such fields with `keyRules` |

Failing to take reasonable security safeguards (s.8(5)) can attract a penalty of up to ₹250 crore (Schedule, item 1).

## What it detects

| Type | Example | How |
| --- | --- | --- |
| `AADHAAR` | `2345 6789 0124` | 12 digits, first digit 2–9, Verhoeff checksum |
| `AADHAAR_VID` | `9123 4567 8901 2346` | 16 digits, Verhoeff, needs "VID" nearby |
| `PAN` | `ABCPE1234F` | format + holder-type letter |
| `GSTIN` | `27AAPFU0939F1ZV` | format + state code + check character |
| `PHONE` | `+91 90000 00001`, `09000000001` | Indian mobiles; landlines when "tel/phone" is nearby |
| `EMAIL` | `john@example.com` | |
| `UPI_ID` | `john@okaxis`, `9000000001@ybl` | handle@psp |
| `PASSPORT` | `K1234567` | Indian passport format |
| `VOTER_ID` | `ABC1234567` | EPIC format |
| `DRIVING_LICENCE` | `MH14 20110062821` | state + RTO + year + serial |
| `VEHICLE_REGISTRATION` | `MH 12 AB 1234`, `22 BH 1234 AA` | state code checked, Bharat series |
| `BANK_ACCOUNT` | `50100123456789` | 9–18 digits with "account/A/c/bank" nearby |
| `IFSC` | `SBIN0001234` | |
| `CARD_NUMBER` | `4111 1111 1111 1111` | 13–19 digits, Luhn |
| `ABHA_NUMBER` | `12-3456-7890-1234` | Ayushman Bharat Health Account number |
| `ABHA_ADDRESS` | `john.doe@abdm` | |
| `IP_ADDRESS` | `203.0.113.42` | IPv4 |
| `DATE_OF_BIRTH` | `12/05/1990`, `3rd March 1988` | with "DOB/born/date of birth" nearby |
| `PIN_CODE` | `411001` | with "PIN/pincode/postal" nearby |
| `NAME` | `Mr. John Doe`, `Name: Jane Roe`, `S/O Richard Roe` | after titles and labels; [dictionaries](#names-and-addresses-without-labels-dictionaries) for the rest |
| `ADDRESS` | `Address: 12, MG Road, Pune` | after an address label; [dictionaries](#names-and-addresses-without-labels-dictionaries) for the rest |
| `CREDENTIAL` | `password: hunter2`, `OTP: 482913` | always fully redacted |

## Reference

### API

| Function or method | Returns |
| --- | --- |
| `maskText(text, options?)` / `masker.maskText(text)` | masked string |
| `maskObject(value, options?)` / `masker.maskObject(value)` | masked deep copy |
| `maskPii(value, options?)` / `masker.mask(value)` | masked string or copy |
| `detectPii(text, options?)` / `masker.detect(text)` | `PiiMatch[]`, sorted, non-overlapping (plain text only) |
| `scanPii(value, options?)` / `masker.scan(value)` | `PiiFinding[]` with `path` and `source` |
| `containsPii(value, options?)` / `masker.containsPii(value)` | `boolean` |
| `masker.maskTextWithMatches(text)` | `{ masked, matches }` |
| `masker.maskObjectWithFindings(value)` | `{ masked, findings }` |
| `masker.maskAs(type, value)` | masked string, no detection |
| `unmaskPii(value, options, unmaskOptions?)` / `masker.unmask(value, opts?)` | value with reversible tokens restored |
| `masker.unmaskText(text, opts?)` / `masker.unmaskObject(value, opts?)` | the same, for a string or an object |
| `masker.isEnabled(type)` | `boolean` |
| `createPiiMasker(options?)` / `new PiiMasker(options?)` | a reusable masker |
| `generateEncryptionKey()` | a new base64 key for `encrypt` |
| `new InMemoryTokenVault()` | a vault for `tokenize` (`forget`, `delete`, `clear`, `size`, `toJSON`, `fromJSON`) |

The one-off functions build a new masker each time you pass options, so if you call them often with options, create a masker once instead.

Exported types: `PiiType`, `PiiMatch`, `PiiFinding`, `PiiDetector`, `PiiMaskerOptions`, `MaskStrategy`, `MaskContext`, `EncryptionOptions`, `TokenVault`, `TokenRecord`, `UnmaskOptions`, and the `PII_TYPES` list.

### Options

| Option | Default | Description |
| --- | --- | --- |
| `types` | all | Only detect these built-in types (your own detector types always run unless excluded). |
| `exclude` | `[]` | Never detect these types. |
| `strategy` | `'partial'` | `'partial'`, `'full'`, `'redact'`, `'hash'`, `'encrypt'`, `'tokenize'` or a function. |
| `strategies` | `{}` | Strategy per type. |
| `maskChar` | `'X'` | Character used by `partial` and `full`. |
| `visibleChars` | see `DEFAULT_VISIBLE_CHARS` | Trailing characters `partial` keeps, per type. |
| `redactTemplate` | `'[{type}]'` | Text used by `redact`. |
| `hashSecret` / `hashLength` | none / `16` | Secret and token length for `hash`. |
| `encryption` | none | `{ key, keyId?, previousKeys?, deterministic? }` for `encrypt` and unmask. |
| `tokenVault` | none | A `TokenVault` for `tokenize` and unmask. |
| `detectors` | `[]` | Your own detectors, or `indianDictionaryDetectors()`. |
| `minConfidence` | `0.5` | Drop matches below this confidence. |
| `allow` | `[]` | Values never masked: strings (any case) or RegExps. |
| `maskByKey` | `true` | Use field names in objects. |
| `keyRules` | `{}` | Add or override field rules, or turn one off with `false`. |
| `skipKeys` | `[]` | Fields left untouched. |
| `scanNumbers` | `true` | Scan integers in objects. |
| `maxDepth` | `64` | Values deeper than this become `[MAX_DEPTH]`. |
| `jsonInStrings` | `true` | Mask JSON found inside strings. |
| `prefilter` | `true` | Use the combined pre-pass. |

### Entry points

| Import | What |
| --- | --- |
| `@manishb/pii-mask` | core: masker, helpers, validators, reversible masking |
| `@manishb/pii-mask/dictionaries` | `indianDictionaryDetectors()` and the word lists |
| `@manishb/pii-mask/stream` | `createMaskStream()`, `maskFile()` |
| `@manishb/pii-mask/pino` | `withPiiMasking()`, `piiMaskPino()` |
| `@manishb/pii-mask/winston` | `piiMaskFormat()` |
| `@manishb/pii-mask/express` | `piiMaskExpress()` |
| `@manishb/pii-mask/fastify` | `piiMaskFastify` plugin |
| `pii-mask` (bin) | the command-line tool |

## Trust and security

- **Zero runtime dependencies.** Only Node's own `node:crypto`, `node:stream` and `node:fs` are used, and the plugins rely on your own copy of pino, winston, Express or Fastify.
- **Provenance.** Releases are published from GitHub Actions with `npm publish --provenance`, so npm shows which commit and workflow built each version.
- **Tested.** CI runs the type check, the build and 160+ tests on Node 24 and 26, with coverage thresholds of 90% for lines and 85% for branches. The coverage badge is generated by CI from the same run.
- **Safe defaults.** Partial masking never shows more than half a value, credentials are always redacted, hashing requires a secret, encryption is authenticated, and anything deeper than `maxDepth` is replaced rather than passed through.
- **Reporting.** See [SECURITY.md](./SECURITY.md) to report a vulnerability privately.

## Notes and limits

- Dictionary detection catches common Indian names and addresses, but not every name. For full coverage of names in free text, add an NER model as a custom detector.
- Health details, salaries and other sensitive facts are not inferred from text. Mark such fields with `keyRules`.
- Detection is synchronous, and its time grows linearly with input size.

## Development

```sh
npm install
npm test             # vitest
npm run coverage     # with thresholds
npm run typecheck
npm run build        # emits dist/ with .d.ts
npm run bench        # performance benchmark
node scripts/set-repo.mjs <owner>/<repo>   # set repository fields and badge links
```

## License

MIT © Manish Bagwari
