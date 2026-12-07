/// <reference types="node" />
/**
 * A page can be opened straight from a link (e.g. /live/… shared on WhatsApp)
 * before the main map has ever set Mapbox's token, and then crashes with
 * "An API access token is required". Every file that creates a map sets it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return files(p);
    return /\.tsx?$/.test(d.name) && !/\.test\.tsx?$/.test(d.name) ? [p] : [];
  });
}

describe('Mapbox token', () => {
  it('is set in every file that creates a map', () => {
    const missing = files(ROOT)
      .filter((f) => fs.readFileSync(f, 'utf8').includes('new mapboxgl.Map('))
      .filter((f) => !fs.readFileSync(f, 'utf8').includes('mapboxgl.accessToken = env.mapboxToken'))
      .map((f) => path.relative(ROOT, f));
    expect(missing).toEqual([]);
  });
});
