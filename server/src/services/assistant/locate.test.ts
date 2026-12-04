import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../config.js', () => ({ config: { anthropicKey: 'test-key' }, integrations: {} }));
const runTool = vi.hoisted(() => vi.fn());
vi.mock('./tools.js', () => ({ TOOLS: [{ name: 'search_place', strict: true, input_schema: {} }], runTool }));
const geo = vi.hoisted(() => ({ geocodeStreets: vi.fn(), searchOsm: vi.fn() }));
vi.mock('../mapbox.js', async (orig) => ({ ...(await orig<typeof import('../mapbox.js')>()), geocodeStreets: geo.geocodeStreets, searchOsm: geo.searchOsm }));
const logMiss = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('../searchLearning.js', () => ({ logMiss }));

import type Anthropic from '@anthropic-ai/sdk';
import { locateAddress, setLocateClient } from './locate.js';

const create = vi.fn();
setLocateClient({ beta: { messages: { create } } } as unknown as Anthropic);
afterEach(() => {
  create.mockReset();
  runTool.mockReset();
  geo.geocodeStreets.mockReset();
  geo.searchOsm.mockReset();
  logMiss.mockClear();
});

const nadi = { id: 'mb-nadi', name: 'NADI Presint 9 Fasa 10', address: 'Jalan P9c, Putrajaya', lat: 2.9381, lng: 101.6765 };

describe('AI address finder', () => {
  it('searches the web without Google, finds the landmark on our map, and pins only our result', async () => {
    create
      .mockResolvedValueOnce({
        stop_reason: 'tool_use',
        content: [
          { type: 'web_search_tool_result', tool_use_id: 'w1', content: [{ type: 'web_search_result', url: 'https://presint9.example/fasa10', title: 'Presint 9 Fasa 10' }] },
          { type: 'tool_use', id: 't1', name: 'search_place', input: { query: 'NADI Presint 9 Fasa 10' } },
        ],
      })
      .mockResolvedValueOnce({
        stop_reason: 'tool_use',
        content: [{ type: 'tool_use', id: 't2', name: 'report_location', input: { place_id: 'mb-nadi', precision: 'exact', area: 'Presint 9, Putrajaya', landmark_query: 'NADI Presint 9 Fasa 10 Putrajaya', note: 'NADI Presint 9 Fasa 10 ialah alamat ini.' } }],
      });
    runTool.mockImplementation(async (_n: string, _i: unknown, ctx: { places: Map<string, unknown> }) => {
      ctx.places.set('mb-nadi', nadi);
      return { results: [nadi] };
    });
    const r = await locateAddress('NADI Presint 9 Fasa 10', { lang: 'ms', near: { lat: 2.93, lng: 101.69 } });
    expect(r).toMatchObject({ precision: 'exact', area: 'Presint 9, Putrajaya', landmarkQuery: 'NADI Presint 9 Fasa 10 Putrajaya' });
    expect(r.place).toEqual(nadi);
    expect(r.sources).toEqual([{ url: 'https://presint9.example/fasa10', title: 'Presint 9 Fasa 10' }]);
    const tools = create.mock.calls[0][0].tools;
    expect(tools[0]).toMatchObject({ type: 'web_search_20260209', max_uses: 3 });
    expect(tools[0].blocked_domains).toContain('google.com');
    expect(create.mock.calls[0][0].model).toBe('claude-sonnet-5-5');
  });

  it('never pins a place the model made up', async () => {
    create.mockResolvedValueOnce({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 't', name: 'report_location', input: { place_id: 'invented', precision: 'exact', area: 'Putrajaya', landmark_query: 'x', note: 'n' } }],
    });
    const r = await locateAddress('Jalan Rekaan 9', { lang: 'en' });
    expect(r.place).toBeNull();
    expect(r.precision).not.toBe('exact'); // only the area it named is kept
    expect(r.landmarkQuery).toBeNull();
  });

  it('carries on after a paused web search turn, and gives up politely', async () => {
    create.mockResolvedValueOnce({ stop_reason: 'pause_turn', content: [{ type: 'server_tool_use', id: 's', name: 'web_search', input: {} }] }).mockResolvedValueOnce({ stop_reason: 'end_turn', content: [{ type: 'text', text: '...' }] });
    const r = await locateAddress('Jalan Hilang 1', { lang: 'ms' });
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0].messages.at(-1).role).toBe('assistant');
    expect(r.precision).toBe('not_found');
    expect(r.note).toMatch(/Tak dapat/);
  });

  it('a nearby landmark or the main road is never pinned: area only', async () => {
    create.mockResolvedValueOnce({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 't', name: 'report_location', input: { place_id: 'mb-nadi', precision: 'area', area: 'Presint 9, Putrajaya', landmark_query: 'NADI Presint 9 Fasa 10', note: 'Jalan P9C/1 di Presint 9, Putrajaya; lokasi tepat tak dapat dipastikan.' } }],
    });
    runTool.mockResolvedValue({ results: [] });
    const r = await locateAddress('Jalan P9C/1', { lang: 'ms' });
    expect(r.place).toBeNull();
    expect(r.precision).toBe('area');
    expect(r.area).toBe('Presint 9, Putrajaya');
    expect(r.landmarkQuery).toBeNull();
  });

  it('a business not on our map is pinned "approx" on the street its web page gives, and the admin is told', async () => {
    const street = { id: 'mb-street', name: 'Jalan Warisan Sentral 2', address: 'Kota Warisan, 43900 Sepang, Selangor', coordinates: { lat: 2.8135, lng: 101.7032 }, kind: 'street', source: 'mapbox' };
    const poi = { id: 'mb-poi', name: 'Warisan Mall', address: 'Kota Warisan', coordinates: { lat: 2.81, lng: 101.7 }, kind: 'poi', source: 'mapbox' };
    geo.geocodeStreets.mockResolvedValue([street, poi]);
    geo.searchOsm.mockResolvedValue([]);
    create
      .mockResolvedValueOnce({
        stop_reason: 'tool_use',
        content: [
          { type: 'web_search_tool_result', tool_use_id: 'w', content: [{ type: 'web_search_result', url: 'https://kss.example/contact', title: 'KSS Service' }] },
          { type: 'tool_use', id: 'f', name: 'find_address', input: { address: 'Jalan Warisan Sentral 2, Kota Warisan, 43900 Sepang' } },
        ],
      })
      .mockResolvedValueOnce({
        stop_reason: 'tool_use',
        content: [{ type: 'tool_use', id: 'r', name: 'report_location', input: { place_id: 'mb-street', precision: 'exact', place_name: 'KSS Service Proton Kota Warisan', area: 'Kota Warisan, Sepang', landmark_query: null, note: 'Di Jalan Warisan Sentral 2.' } }],
      });
    const r = await locateAddress('kss proton kota warisan', { lang: 'ms' });
    // find_address only offers streets/addresses, and its result is never "exact"
    const toolResult = create.mock.calls[1][0].messages.at(-1).content[0];
    expect(JSON.parse(toolResult.content).results.map((x: { id: string }) => x.id)).toEqual(['mb-street']);
    expect(r.precision).toBe('approx');
    expect(r.place).toMatchObject({ name: 'KSS Service Proton Kota Warisan', lat: 2.8135, lng: 101.7032 });
    expect(r.place?.address).toContain('Jalan Warisan Sentral 2');
    expect(r.landmarkQuery).toBeNull();
    expect(logMiss).toHaveBeenCalledWith('kss proton kota warisan', 'no_results', expect.objectContaining({ hint: { name: 'KSS Service Proton Kota Warisan', lat: 2.8135, lng: 101.7032 } }));
  });

  it('"approx" for a map place that did not come from an address lookup is not pinned', async () => {
    create.mockResolvedValueOnce({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 't', name: 'search_place', input: { query: 'x' } }],
    }).mockResolvedValueOnce({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'r', name: 'report_location', input: { place_id: 'mb-nadi', precision: 'approx', place_name: 'X', area: 'Putrajaya', landmark_query: null, note: 'n' } }],
    });
    runTool.mockImplementation(async (_n: string, _i: unknown, ctx: { places: Map<string, unknown> }) => {
      ctx.places.set('mb-nadi', nadi);
      return { results: [nadi] };
    });
    const r = await locateAddress('Tempat X', { lang: 'ms' });
    expect(r.place).toBeNull();
    expect(r.precision).toBe('area');
    expect(logMiss).not.toHaveBeenCalled();
  });
});
