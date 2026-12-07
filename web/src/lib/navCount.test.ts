import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
});

const rpc = vi.fn(() => Promise.resolve({ error: null }));
vi.mock('./supabase', () => ({ supabase: { rpc: (...a: unknown[]) => (rpc as (...x: unknown[]) => unknown)(...a) } }));

const { countNavigation } = await import('./activity');

describe('navigation counts', () => {
  beforeEach(() => {
    rpc.mockClear();
    localStorage.clear();
  });

  it('sends only the event and the destination state', () => {
    countNavigation('start', { lat: 3.14, lng: 101.69 });
    countNavigation('arrive', { lat: 1.49, lng: 103.74 });
    countNavigation('start', { lat: 51.5, lng: -0.12 });
    expect(rpc.mock.calls).toEqual([
      ['count_nav', { p_event: 'start', p_state: 'kl' }],
      ['count_nav', { p_event: 'arrive', p_state: 'johor' }],
      ['count_nav', { p_event: 'start', p_state: 'other' }],
    ]);
  });

  it('skips phones that opted out of statistics', () => {
    localStorage.setItem('jalango:no-stats', '1');
    countNavigation('start', { lat: 3.14, lng: 101.69 });
    expect(rpc).not.toHaveBeenCalled();
  });
});
