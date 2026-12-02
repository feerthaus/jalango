import { describe, expect, it } from 'vitest';
import { ago, areaCard, canShareReportCard, reportCard, spotUrl } from './shareCard';

const now = Date.parse('2026-12-02T10:00:00Z');
const report = { report_type: 'flood' as const, description: 'Air paras lutut depan masjid', latitude: 2.8935, longitude: 101.6345, created_at: '2026-12-02T09:48:00Z', confirm_count: 3, flood_passable: false };

describe('share cards', () => {
  it('police and roadblock (SJR) reports are shared too', () => {
    expect(canShareReportCard('police')).toBe(true);
    const c = reportCard({ ...report, report_type: 'roadblock', description: null, confirm_count: 0, flood_passable: null }, 'ms', 'https://jalango.my', now)!;
    expect(c.title).toBe('Sekatan jalan raya (SJR)');
    expect(c.lines).toEqual(['Dilaporkan 12 minit lalu']);
    expect(c.url).toContain('utm_campaign=report-card-roadblock');
  });
  it('a flood report card: status, description, age, link to the spot', () => {
    const c = reportCard(report, 'ms', 'https://jalango.my', now)!;
    expect(c.title).toBe('Banjir');
    expect(c.tone).toBe('sky');
    expect(c.lines).toEqual(['TAK BOLEH LALU', 'Air paras lutut depan masjid', 'Dilaporkan 12 minit lalu · 3 pengesahan']);
    expect(c.disclaimer).toMatch(/belum disahkan/);
    expect(c.url).toBe('https://jalango.my/?tempat=2.893500%2C101.634500&utm_campaign=report-card-flood');
  });
  it('an area warning card names the place, counts and source', () => {
    const c = areaCard({ kind: 'blackspot', title_ms: 'Lebuhraya Karak KM 40', title_en: null, latitude: 3.4, longitude: 101.8, incidents: 12, fatal: 2, source_name: 'Sinar Harian', source_date: '2026-11-20' }, 'ms', 'https://jalango.my');
    expect(c.title).toBe('Kawasan kerap kemalangan');
    expect(c.lines).toEqual(['Lebuhraya Karak KM 40', '12 kejadian dilaporkan · 2 maut', 'Sumber: Sinar Harian · 2026-11-20']);
    expect(c.url).toContain('utm_campaign=area-card-blackspot');
  });
  it('relative times in both languages', () => {
    expect(ago('2026-12-02T09:59:30Z', 'ms', now)).toBe('baru tadi');
    expect(ago('2026-12-02T07:00:00Z', 'en', now)).toBe('3 h ago');
    expect(ago('2026-11-30T10:00:00Z', 'ms', now)).toBe('2 hari lalu');
  });
  it('spot links keep coordinates to 6 decimals', () => expect(spotUrl('https://jalango.my', 3.1, 101.7, 'x')).toBe('https://jalango.my/?tempat=3.100000%2C101.700000&utm_campaign=x'));
});
