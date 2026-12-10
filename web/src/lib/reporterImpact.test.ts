import { describe, expect, it } from 'vitest';
import { nextLevel, reporterLevel } from './reporterImpact';

describe('reporter badges', () => {
  it('levels by reports, and confirmations for the top badge', () => {
    expect(reporterLevel({ reports: 0, confirms: 0 })).toBe('none');
    expect(reporterLevel({ reports: 1, confirms: 0 })).toBe('reporter');
    expect(reporterLevel({ reports: 12, confirms: 3 })).toBe('active');
    expect(reporterLevel({ reports: 60, confirms: 10 })).toBe('active'); // many reports, few confirmed
    expect(reporterLevel({ reports: 50, confirms: 25 })).toBe('hero');
  });
  it('says what the next badge needs', () => {
    expect(nextLevel({ reports: 0, confirms: 0 })).toEqual({ level: 'reporter', reports: 1, confirms: 0 });
    expect(nextLevel({ reports: 4, confirms: 0 })).toEqual({ level: 'active', reports: 6, confirms: 0 });
    expect(nextLevel({ reports: 55, confirms: 20 })).toEqual({ level: 'hero', reports: 0, confirms: 5 });
    expect(nextLevel({ reports: 50, confirms: 25 })).toBeNull();
  });
});
