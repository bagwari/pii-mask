import { describe, expect, it } from 'vitest';
import { PiiMasker, maskObject, scanPii } from '../src/index.js';
import { aadhaar, gstin } from './helpers.js';

// Synthetic test data only: checksum-valid but not real people.
const AADHAAR = aadhaar('23456789012');
const AADHAAR_SPACED = `${AADHAAR.slice(0, 4)} ${AADHAAR.slice(4, 8)} ${AADHAAR.slice(8)}`;
const GSTIN = gstin('27AAPFU0939F1Z');

/** Every raw value that must not survive masking anywhere in the output. */
const RAW_PII = [
  AADHAAR,
  AADHAAR_SPACED,
  'ABCPE1234F',
  GSTIN,
  '9876543210',
  '9123456789',
  '9988776655',
  'rahul.sharma@example.com',
  'priya.verma@example.org',
  'rahul@okaxis',
  'K1234567',
  'ABC1234567',
  'MH14 20110062821',
  'MH 12 AB 1234',
  '50100123456789',
  '4111 1111 1111 1111',
  '12-3456-7890-1234',
  'rahul.s@abdm',
  '203.0.113.42',
  '12/05/1990',
  'Rahul',
  'Sharma',
  'Suresh Sharma',
  'Priya Verma',
  'Anil Kumar',
  '221B, MG Road',
  '411001',
  'S3cr3t!pass',
];

const buildPayload = () => ({
  requestId: 'req-001',
  createdAt: new Date('2026-12-09T08:00:00Z'),
  tenant: {
    id: 42,
    region: 'IN-MH',
    org: {
      legalEntity: { gstin: GSTIN, tradeName: 'Acme Traders' },
      branches: [
        {
          code: 'PUN-01',
          departments: [
            {
              name: false as const, // not a person name: a flag in this schema
              teams: [
                {
                  label: 'KYC',
                  members: [
                    {
                      employee: {
                        profile: {
                          personal: {
                            firstName: 'Rahul',
                            lastName: 'Sharma',
                            fatherName: 'Suresh Sharma',
                            dob: '12/05/1990',
                            identity: {
                              aadhaar_number: AADHAAR,
                              pan: 'ABCPE1234F',
                              documents: [
                                { kind: 'passport', number: 'K1234567', note: 'Passport K1234567 valid till 2031' },
                                { kind: 'voter', number: 'ABC1234567', note: 'EPIC ABC1234567' },
                                { kind: 'dl', number: 'MH14 20110062821', note: 'DL MH14 20110062821' },
                              ],
                            },
                          },
                          contact: {
                            phones: [9876543210, '+91 91234 56789'],
                            email: 'rahul.sharma@example.com',
                            address: {
                              line1: '221B, MG Road',
                              city: 'Pune',
                              pincode: '411001',
                            },
                          },
                          finance: {
                            bank: { accountNumber: '50100123456789', ifsc: 'HDFC0001234' },
                            upiId: 'rahul@okaxis',
                            cards: [{ cardNumber: '4111 1111 1111 1111', expiry: '12/29' }],
                          },
                          health: { abha: '12-3456-7890-1234', abhaAddress: 'rahul.s@abdm' },
                          auth: { password: 'S3cr3t!pass', lastLoginIp: '203.0.113.42' },
                        },
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  audit: {
    events: [
      {
        at: '2026-12-09T08:01:00Z',
        meta: new Map<string, unknown>([
          ['ip', '203.0.113.42'],
          [
            'payload',
            {
              level1: {
                level2: {
                  level3: {
                    level4: {
                      level5: {
                        // Free text with no telling keys: only content detection can find these.
                        comment: `Customer Ms. Priya Verma (priya.verma@example.org, ph 9988776655) shared Aadhaar ${AADHAAR_SPACED} and PAN ABCPE1234F.`,
                        transcript: [
                          'Agent: please confirm your vehicle number',
                          'Caller: it is MH 12 AB 1234, and my name is Anil Kumar',
                        ],
                      },
                    },
                  },
                },
              },
            },
          ],
        ]),
      },
    ],
  },
});

describe('deeply nested object with PII', () => {
  it('masks every PII value at every depth and leaves non-PII untouched', () => {
    const input = buildPayload();
    const masked = maskObject(input);

    // 1. No raw PII anywhere in the output, however deep.
    const serialized = JSON.stringify(masked, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v));
    for (const raw of RAW_PII) expect(serialized, `leaked: ${raw}`).not.toContain(raw);

    // 2. Spot-check the masked shapes at the deepest levels.
    const person = masked.tenant.org.branches[0]!.departments[0]!.teams[0]!.members[0]!.employee.profile;
    expect(person.personal).toMatchObject({
      firstName: 'RXXXX',
      lastName: 'SXXXXX',
      fatherName: 'SXXXXX SXXXXX',
      dob: 'XX/XX/XXXX',
    });
    expect(person.personal.identity.aadhaar_number).toBe(`XXXXXXXX${AADHAAR.slice(8)}`);
    expect(person.personal.identity.pan).toBe('XXXXXX234F');
    expect(person.personal.identity.documents[0]!.note).toBe('Passport XXXXX567 valid till 2031');
    expect(person.contact.phones).toEqual(['XXXXXX3210', '+91 XXXXX X6789']);
    expect(person.contact.address).toEqual({ line1: 'XXXX, XX XXXX', city: 'XXXX', pincode: 'XXXXXX' });
    expect(person.finance.bank).toEqual({ accountNumber: 'XXXXXXXXXX6789', ifsc: 'HDFCXXXXXXX' });
    expect(person.finance.upiId).toBe('rXXXX@okaxis');
    expect(person.finance.cards[0]!.cardNumber).toBe('XXXX XXXX XXXX 1111');
    expect(person.health).toEqual({ abha: 'XX-XXXX-XXXX-1234', abhaAddress: 'rXXXX.X@abdm' });
    expect(person.auth.password).toBe('[CREDENTIAL]');

    const deep = (masked.audit.events[0]!.meta.get('payload') as any).level1.level2.level3.level4.level5;
    expect(deep.comment).toBe(
      `Customer Ms. PXXXX VXXXX (pXXXX.XXXXX@example.org, ph XXXXXX6655) shared Aadhaar XXXX XXXX ${AADHAAR.slice(8)} and PAN XXXXXX234F.`,
    );
    expect(deep.transcript).toEqual([
      'Agent: please confirm your vehicle number',
      'Caller: it is XX XX XX 1234, and my name is AXXX KXXXX',
    ]);

    // 3. Non-PII is unchanged and types are kept.
    expect(masked.requestId).toBe('req-001');
    expect(masked.tenant.id).toBe(42);
    expect(masked.tenant.org.legalEntity.tradeName).toBe('Acme Traders');
    expect(masked.tenant.org.branches[0]!.departments[0]!.name).toBe(false);
    expect(masked.tenant.org.branches[0]!.departments[0]!.teams[0]!.label).toBe('KYC');
    expect(masked.createdAt).toEqual(new Date('2026-12-09T08:00:00Z'));
    expect(masked.audit.events[0]!.meta).toBeInstanceOf(Map);
    expect(person.finance.cards[0]!.expiry).toBe('12/29');

    // 4. The input object was not modified.
    expect(input).toEqual(buildPayload());
  });

  it('reports the full path of each finding', () => {
    const findings = scanPii(buildPayload());
    const paths = findings.map((f) => `${f.type} ${f.path.join('.')}`);
    expect(paths).toContain(
      'AADHAAR tenant.org.branches.0.departments.0.teams.0.members.0.employee.profile.personal.identity.aadhaar_number',
    );
    expect(paths).toContain('EMAIL audit.events.0.meta.payload.level1.level2.level3.level4.level5.comment');
    expect(paths).toContain('AADHAAR audit.events.0.meta.payload.level1.level2.level3.level4.level5.comment');
    expect(findings.find((f) => f.type === 'PAN' && f.source === 'content')?.value).toBe('ABCPE1234F');
    expect(findings.length).toBeGreaterThanOrEqual(30);
  });

  it('gives the same pseudonym for the same person at different depths with the hash strategy', () => {
    const masker = new PiiMasker({ strategy: 'hash', hashSecret: 'test-secret' });
    const masked = masker.maskObject(buildPayload());
    const person = masked.tenant.org.branches[0]!.departments[0]!.teams[0]!.members[0]!.employee.profile;
    const pseudonym = person.personal.identity.aadhaar_number as string;
    expect(pseudonym).toMatch(/^\[AADHAAR:[0-9a-f]{16}\]$/);
    const deep = (masked.audit.events[0]!.meta.get('payload') as any).level1.level2.level3.level4.level5;
    expect(deep.comment).toContain(pseudonym);
  });

  it('fails closed beyond maxDepth instead of leaking deep values', () => {
    const masked = new PiiMasker({ maxDepth: 5 }).maskObject(buildPayload());
    const serialized = JSON.stringify(masked, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v));
    for (const raw of RAW_PII) expect(serialized).not.toContain(raw);
    expect(serialized).toContain('[MAX_DEPTH]');
  });
});
