import { describe, expect, it } from 'vitest';
import { crc16, namesMatch, parseDuitNow, parseTlv } from './duitnow';

// the company's own static DuitNow QR (public: it is printed for customers)
const COMPANY = '00020201021126690014A000000615000101065887340220MAEPP111209529300716031317808130648165204000053034585802MY5926CIRCUIT TREE LABS SERVICES6002MY6304B681';

describe('DuitNow QR', () => {
  it('reads a real DuitNow QR and its account name', () => {
    expect(parseDuitNow(COMPANY)).toEqual({ ok: true, name: 'CIRCUIT TREE LABS SERVICES' });
    expect(crc16(COMPANY.slice(0, -4))).toBe('B681');
    expect(parseTlv(COMPANY)?.get('53')).toBe('458');
  });
  it('refuses a changed QR, a non-DuitNow QR and plain text', () => {
    expect(parseDuitNow(COMPANY.replace('CIRCUIT TREE LABS', 'SOMEONE ELSE XXXX')).reason).toBe('bad_crc');
    const other = '000201010211' + '2620' + '0010A00000999901020X' + '5802MY5904TEST6304';
    expect(parseDuitNow(other + crc16(other)).reason).toBe('not_duitnow');
    expect(parseDuitNow('https://wa.me/60123').reason).toBe('not_emv');
  });
  it('matches names loosely', () => {
    expect(namesMatch('AHMAD BIN ALI', 'Ahmad Ali')).toBe(true);
    expect(namesMatch('MOHD FIRDAUS', 'Mohd Firdaus bin Abdullah')).toBe(true);
    expect(namesMatch('SITI AMINAH', 'Ahmad Ali')).toBe(false);
  });
});
