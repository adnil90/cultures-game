import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { manifest } from './vite.config.ts';

function metaContent(html: string, name: string): string[] {
  return (html.match(/<meta\b[^>]*>/g) ?? [])
    .filter((tag) => tag.includes(`name="${name}"`))
    .map((tag) => /\bcontent="([^"]*)"/.exec(tag)?.[1] ?? '');
}

describe('the installed app', () => {
  it('the installed name stays the English working title Cultures with manifest lang en', () => {
    const html = readFileSync(new URL('index.html', import.meta.url), 'utf8');

    expect(manifest).toMatchObject({
      name: 'Cultures',
      short_name: 'Cultures',
      lang: 'en',
    });
    expect(metaContent(html, 'apple-mobile-web-app-title')).toEqual([
      'Cultures',
    ]);
  });
});
