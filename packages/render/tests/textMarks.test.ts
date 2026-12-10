import { describe, expect, it } from 'vitest';
import { defaultRegistry, evaluateSheet } from '@kalketa/core';
import { catalogFor } from '@kalketa/i18n';
import { buildPrintDocument, renderBlockHtml } from '../src/index.js';

const cs = catalogFor('cs');
const sheet = [
  '## Moment {M}',
  '"Závěr: nosník unese {=M | kN·m} při délce {L} = {=L}, tedy {=ok}."',
  'L := 6 m',
  'q := 10 kN/m',
  'M := q·L^2/8 | kN·m',
  'ok := M < 100 kN·m',
  '"Délka {=L | mm}, průřez {S_min}, {red}červeně{/}."',
  '## Hodnota {=M}',
  '"Nemá {=x_9}, ani {=L | kg}."',
].join('\n');
const result = evaluateSheet(sheet);
const blocks = buildPrintDocument(result, { catalog: cs, registry: defaultRegistry, digits: 4, title: 'T' }).blocks;
const text = (line: number) => renderBlockHtml(blocks.find((b) => 'line' in b && b.line === line)!, cs).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

describe('quantities named in text', () => {
  it('set a name as a formula does and a value with its unit, above or below where it is defined', () => {
    expect(text(1)).toBe('Moment M');
    expect(text(2)).toBe('Závěr: nosník unese 45 kN·m při délce L = 6 m, tedy ano.');
    expect(text(7)).toContain('Délka 6 000 mm');
    expect(text(7)).toContain('červeně');
    expect(text(8)).toBe('Hodnota 45 kN·m');
  });

  it('leaves what it cannot set as written and warns of it', () => {
    // The index of x_9 is set as in any text; the braces stay, so the missing value shows.
    expect(text(9)).toBe('Nemá {=x9}, ani {=L | kg}.');
    expect(result.diagnostics.map((d) => [d.code, d.params['name'], d.span.line])).toEqual([
      ['W-TEXT-NAME', 'S_min', 7],
      ['W-TEXT-NAME', 'x_9', 9],
    ]);
  });
});
