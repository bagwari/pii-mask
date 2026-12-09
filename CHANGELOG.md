# Changelog

## 1.0.1

- Fix: after a name label, a leading honorific is no longer masked as the name (`Name: Mr. John Doe` now gives `Name: Mr. JXXX DXX`, not `Name: MX. JXXX DXX`).
- README: CI and coverage badges now point at github.com/bagwari/pii-mask, so they show on the npm page.

## 1.0.0

- First stable release. The public API (PiiMasker, maskText, maskObject, scanPii, unmask, plugins, stream, CLI) now follows semver.

- Security: hostile input could make `maskText` (and the express, fastify, pino and winston plugins) take seconds. Unbalanced brackets such as `[[[[…` or `{"a":{"a":…` made the JSON-in-strings scan quadratic, and strings with tens of thousands of matches made overlap resolution quadratic. Both are now linear: the JSON scan has a nesting cap (64) and a work budget, after which the rest of the string gets plain-text detection only.

## 0.3.0

- JSON inside strings: plain and string-escaped JSON (CloudWatch, API Gateway) is parsed, masked with field-name rules and written back (`jsonInStrings`, on by default).
- Opt-in dictionary detectors for Indian names and unlabelled addresses: `@manishb/pii-mask/dictionaries`.
- Plugins: `@manishb/pii-mask/pino`, `/winston`, `/express`, `/fastify` (optional peer dependencies).
- Streaming: `@manishb/pii-mask/stream` (`createMaskStream`, `maskFile`) and a `pii-mask` CLI.
- Performance: one combined pre-pass skips all detectors when nothing can match (about 3x faster on typical logs; `prefilter` option); `npm run bench`.
- `Error` objects are masked (message, stack, cause) and keep their class.
- CI on Node 24 and 26 with coverage thresholds and a self-hosted coverage badge; provenance publishing workflow; SECURITY.md; DPDP mapping table in the README.

## 0.2.0

- Reversible masking: new `encrypt` strategy (AES-256-GCM, key ids for rotation, optional deterministic mode) and `tokenize` strategy (pluggable `TokenVault`, `InMemoryTokenVault` included with erasure via `forget`).
- `unmask`, `unmaskText`, `unmaskObject` and `unmaskPii` restore reversible tokens in strings and nested objects, including original numbers, bigints and dates.
- `generateEncryptionKey()` helper.

## 0.1.1

- README: step-by-step usage guide covering strings, objects, detection, every option, masking strategies, custom detectors, validators, and recipes for Express, pino, winston and CommonJS.

## 0.1.0

- First release: detection and masking of Indian personal-data identifiers (Aadhaar, Aadhaar VID, PAN, GSTIN, phone, email, UPI, passport, voter ID, driving licence, vehicle registration, bank account, IFSC, card, ABHA, IP, date of birth, PIN code, names, addresses, credentials) in text and nested objects.
