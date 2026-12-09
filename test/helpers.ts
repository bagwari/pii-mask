import { gstinCheckChar, verhoeffCheckDigit } from '../src/index.js';

/** Builds a checksum-valid Aadhaar from 11 digits (test data only, not a real person). */
export const aadhaar = (first11 = '23456789012'): string => first11 + verhoeffCheckDigit(first11);
export const vid = (first15 = '912345678901234'): string => first15 + verhoeffCheckDigit(first15);
export const gstin = (first14 = '27AAPFU0939F1Z'): string => first14 + gstinCheckChar(first14);
