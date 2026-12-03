/**
 * DuitNow QR (Malaysia's EMV merchant QR): read the text inside a QR and check
 * it before a driver's QR is saved (R4: passengers pay the driver directly).
 * Pure functions, tested; no network.
 */

export interface DuitNowInfo {
  ok: boolean;
  /** account name printed in the QR (tag 59) */
  name: string | null;
  /** why it was refused */
  reason?: 'not_emv' | 'bad_crc' | 'not_duitnow' | 'no_name';
}

/** Tag-length-value fields of an EMV QR ("00" "02" "01" …). Null if malformed. */
export function parseTlv(s: string): Map<string, string> | null {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    const tag = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(tag) || !Number.isInteger(len) || i + 4 + len > s.length) return null;
    out.set(tag, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}

/** CRC-16/CCITT-FALSE, as EMV QR uses (tag 63). */
export function crc16(s: string): string {
  let c = 0xffff;
  for (const ch of new TextEncoder().encode(s)) {
    c ^= ch << 8;
    for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}

const DUITNOW_AID = 'A000000615';

export function parseDuitNow(raw: string): DuitNowInfo {
  const s = raw.trim();
  const tlv = s.startsWith('0002') ? parseTlv(s) : null;
  if (!tlv || !tlv.has('63')) return { ok: false, name: null, reason: 'not_emv' };
  if (crc16(s.slice(0, -4)) !== s.slice(-4).toUpperCase()) return { ok: false, name: null, reason: 'bad_crc' };
  // merchant account information (tags 26–51) must carry the DuitNow AID
  const isDuitNow = [...tlv.entries()].some(([k, v]) => Number(k) >= 26 && Number(k) <= 51 && v.includes(DUITNOW_AID));
  if (!isDuitNow) return { ok: false, name: null, reason: 'not_duitnow' };
  const name = tlv.get('59')?.trim() || null;
  if (!name) return { ok: false, name: null, reason: 'no_name' };
  return { ok: true, name };
}

/** Loose name match: every word of the shorter name appears in the other (bank names are often shortened). */
export function namesMatch(a: string, b: string): boolean {
  const w = (x: string) => x.toUpperCase().replace(/\b(BIN|BINTI|BT|BTE|A\/L|A\/P|@)\b/g, ' ').split(/[^A-Z0-9]+/).filter((p) => p.length > 1);
  const [x, y] = [w(a), w(b)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every((p) => y.includes(p));
}
