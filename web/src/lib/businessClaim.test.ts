import { describe, expect, it } from 'vitest';
import { kindForCategory, shopTypeForCategory } from './businessClaim';

describe('"Ini bisnes saya" picks the kind of business from the map place', () => {
  it('restaurants are food, hotels homestays, the rest shops', () => {
    expect(kindForCategory('restaurant')).toBe('food');
    expect(kindForCategory('hotel')).toBe('homestay');
    expect(kindForCategory('car_repair')).toBe('shop');
    expect(kindForCategory(undefined)).toBe('shop');
  });

  it('suggests the kind of shop where the map knows it', () => {
    expect(shopTypeForCategory('car_repair')).toBe('bengkel');
    expect(shopTypeForCategory('grocery')).toBe('runcit');
    expect(shopTypeForCategory('clinic')).toBe('kesihatan');
    expect(shopTypeForCategory('attraction')).toBeUndefined();
  });
});
