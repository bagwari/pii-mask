import { describe, expect, it } from 'vitest';
import { PiiMasker } from '../src/index.js';
import { indianDictionaryDetectors, INDIAN_FIRST_NAMES } from '../src/dictionaries/index.js';

const masker = new PiiMasker({ detectors: indianDictionaryDetectors() });

describe('dictionary detectors', () => {
  it.each([
    ['Spoke to Rahul Sharma today about the refund', 'Spoke to RXXXX SXXXXX today about the refund'],
    ['spoke to rahul sharma today', 'spoke to rXXXX sXXXXX today'],
    ['Priya Venkataraman will call back', 'PXXXX VXXXXXXXXXXX will call back'],
    ['Ketan Deshpande approved it', 'KXXXX DXXXXXXXX approved it'],
    [
      'Deliver to Flat 4B, Sunshine Apartments, Linking Road, Bandra, Mumbai 400050 by Friday',
      'Deliver to XXXX XX, XXXXXXXX XXXXXXXXXX, XXXXXXX XXXX, XXXXXX, XXXXXX XXXXXX by Friday',
    ],
    ['lives at 12 MG Road, Pune', 'lives at XX XX XXXX, XXXX'],
    ['Customer address 221, Sector 21, Gurugram, Haryana 122001.', 'Customer address XXX, XXXXXX XX, XXXXXXXX, XXXXXXX XXXXXX.'],
  ])('%s', (input, expected) => {
    expect(masker.maskText(input)).toBe(expected);
  });

  it.each([
    'Meet at Sai Hospital near Ram Mandir',
    'The meeting is in Pune on Monday',
    'Kiran said the Order Shipped',
    'Asha Kiran Hospital',
    'Order shipped to Mumbai',
  ])('leaves alone: %s', (input) => {
    expect(masker.maskText(input)).toBe(input);
  });

  it('is off unless you add it', () => {
    expect(new PiiMasker().maskText('Spoke to Rahul Sharma today')).toBe('Spoke to Rahul Sharma today');
  });

  it('can be extended, replaced or narrowed', () => {
    const extended = new PiiMasker({ detectors: indianDictionaryDetectors({ firstNames: ['Zubin'], surnames: ['Wadia'] }) });
    expect(extended.maskText('ping zubin wadia')).toBe('ping zXXXX wXXXX');
    const namesOnly = new PiiMasker({ detectors: indianDictionaryDetectors({ addresses: false }) });
    expect(namesOnly.maskText('lives at 12 MG Road, Pune')).toBe('lives at 12 MG Road, Pune');
    const replaced = new PiiMasker({ detectors: indianDictionaryDetectors({ replace: true, firstNames: ['Zubin'], surnames: ['Wadia'] }) });
    expect(replaced.maskText('rahul sharma')).toBe('rahul sharma');
    expect(INDIAN_FIRST_NAMES.length).toBeGreaterThan(300);
  });
});
