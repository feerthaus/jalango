import { describe, expect, it } from 'vitest';
import { freeDriveBearing } from './freeDrive';

describe('freeDriveBearing', () => {
  it('turns the map with the car when driving', () => {
    expect(freeDriveBearing(19, 92)).toBe(92); // 68 km/h heading east: car points up, not sideways
    expect(freeDriveBearing(10, -90)).toBe(270);
  });
  it('leaves the map alone when stopped, crawling or without a heading', () => {
    expect(freeDriveBearing(0, 92)).toBeNull();
    expect(freeDriveBearing(2, 92)).toBeNull();
    expect(freeDriveBearing(19, null)).toBeNull();
    expect(freeDriveBearing(null, 92)).toBeNull();
  });
});
