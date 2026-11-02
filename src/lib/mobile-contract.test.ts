import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('shared mobile business rules', () => {
  for (const [mobile, server] of [['domain', 'constants'], ['pricing', 'pricing'], ['format', 'format']]) {
    it(`keeps ${mobile} identical to the server source`, () => {
      const normalize = (s: string) => s.replace(/\r\n/g, '\n');
      expect(normalize(readFileSync(`apps/mobile/src/${mobile}.ts`, 'utf8')))
        .toBe(normalize(readFileSync(`src/lib/${server}.ts`, 'utf8')));
    });
  }
});
