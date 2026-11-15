import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { defaultRegistry, evaluateSheet } from '@kalketa/core';
import { catalogFor } from '@kalketa/i18n';
import { blockLatex, buildPrintDocument, nameNode, renderBlockHtml, toMathML, toText, type PrintBlock } from '../src/index.js';

const cs = catalogFor('cs');
const plain = (text: string) => text.replace(/\s+/g, ' ');
const blocks = (source: string, money?: 'cents' | 'whole'): readonly PrintBlock[] => buildPrintDocument(evaluateSheet(source), { catalog: cs, registry: defaultRegistry, digits: 4, title: 'T', ...(money ? { money } : {}) }).blocks;
const equation = (source: string) => {
  const block = blocks(source).at(-1)!;
  return block.kind === 'equation' ? block : undefined;
};

describe('formulas as on paper', () => {
  it('set a value by a condition under one brace, with the words of the language', () => {
    const block = equation('λ := 0.15\nk := if(λ ≤ 0.2, 1.0, if(λ ≤ 0.5, 0.9, 0.8))')!;
    expect(plain(toText(block.lines[0]!.rhs))).toBe('{ 1 pro λ≤0,2; 0,9 pro λ≤0,5; 0,8 jinak }');
    expect(toMathML(block.lines[0]!.rhs)).toContain('<mo stretchy="true">{</mo><mtable class="cases">');
  });

  it('round down and up with their brackets', () => {
    const block = equation('x := 2.7\nn := floor(x) + ceil(x)')!;
    expect(plain(toText(block.lines[0]!.rhs))).toBe('⌊x⌋+⌈x⌉');
  });

  it('set a dot, two dots or a hat over the letter of a name', () => {
    const block = equation('ẋ_0 := 2 m/s\nv := ẋ_0')!;
    expect(toMathML(block.lines[0]!.rhs)).toContain('<msub><mover accent="true"><mi>x</mi><mo stretchy="false">˙</mo></mover><mn>0</mn></msub>');
  });

  it('frame the result of a line marked {box}, and only that', () => {
    const marked = equation('a := 2\nb := 3\nc := a·b {box}')!;
    expect(toText(marked.lines.at(-1)!.rhs)).toBe('[6]');
    expect(marked.lines.slice(0, -1).every((l) => !toText(l.rhs).startsWith('['))).toBe(true);
    expect(renderBlockHtml(marked, cs)).toContain('<mrow class="boxed">');
    expect(toText(equation('a := 2\nc := a·3')!.lines.at(-1)!.rhs)).toBe('6');
  });
});

describe('formulas as LaTeX', () => {
  const tex = (source: string) => blockLatex(blocks(source).at(-1)!)!;

  it('give the whole line, as KaTeX reads it again', () => {
    const line = tex('q := 12 kN/m\nL := 5 m\nM := q·L^2/8');
    expect(line).toBe('M = \\frac{q \\cdot {L}^{2}}{8} = \\frac{12 \\, \\mathrm{kN/m} \\cdot {\\left(5 \\, \\mathrm{m}\\right)}^{2}}{8} = 37{,}5 \\, \\mathrm{kN\\cdot m}');
    expect(() => katex.renderToString(line, { throwOnError: true })).not.toThrow();
  });

  it('set the conditions of a solution apart from its equation (= 0 \\quad Ω ∈ ℝ, not 0 Ω ∈ ℝ)', () => {
    const line = tex('k := 2 N/m\nm := 1 kg\nsolve Ω ∈ ℝ, Ω > 0 s^-2: (k - m·Ω)·(3·k - m·Ω) == 0');
    expect(line).toContain('&= 0 \\quad \\Omega \\in \\mathbb{R}');
    expect(() => katex.renderToString(line, { throwOnError: true })).not.toThrow();
  });

  it('keep Greek letters, indices, roots, braces and frames', () => {
    const samples = [
      tex('M_k := 100 N·m\nτ_dov := 50 MPa\nd := cbrt(16·M_k/(π·τ_dov)) {box}'),
      tex('λ := 0.15\nk := if(λ ≤ 0.2, 1.0, 0.8)'),
      tex('ẋ := 2 m/s\nv := abs(ẋ)'),
    ];
    for (const line of samples) expect(() => katex.renderToString(line, { throwOnError: true })).not.toThrow();
    expect(samples[0]).toContain('\\boxed{');
    expect(samples[0]).toContain('\\sqrt[3]{');
    expect(samples[0]).toContain('{\\tau }_{\\mathrm{dov}}');
    expect(samples[1]).toContain('\\begin{cases}');
    expect(samples[1]).toContain('\\text{pro}');
    expect(samples[2]).toContain('\\dot{x}');
  });

  it('set the steps with names of their own (a solved equation) one under another', () => {
    const line = tex(['m_1 := 9 kg', 'm_2 := 1 kg', 'k_1 := 38 N/m', 'k_2 := 2 N/m', 'k_3 := 3 N/m', 'solve Ω ∈ ℝ, Ω > 0 s^-2: (k_1 + k_2 - m_1·Ω)·(k_2 + k_3 - m_2·Ω) - k_2^2 == 0 {exact}'].join('\n'));
    expect(line.startsWith('\\begin{aligned}')).toBe(true);
    expect(line).toContain('\\\\ {\\Omega }_{1} &= \\frac{49}{9}');
    expect(line).toContain('\\Omega \\in \\mathbb{R}');
    expect(line).not.toMatch(/[−∈ℝ]/);
    expect(() => katex.renderToString(line, { throwOnError: true })).not.toThrow();
  });
});

describe('a solve by a relation', () => {
  it('names a relation printed above by its number; one hidden above is written out', () => {
    const shown = blocks('relation y == 2·x {eq=Primka}\nsolve x: Primka guess x = 1').at(-1)!;
    expect(shown.kind === 'equation' && shown.from).toEqual(['(1)']);
    expect(renderBlockHtml(shown, cs)).toContain('<div class="from-relation">Z rovnice (1):</div>');
    const hidden = blocks('@hide\nrelation y == 2·x {eq=Primka}\n@show\nsolve x: Primka guess x = 1').at(-1)!;
    expect(hidden.kind === 'equation' && hidden.from).toBe(undefined);
    expect(hidden.kind === 'equation' && toText(hidden.lines[0]!.lhs!)).toBe('y');
  });
});

describe('names of differences', () => {
  it('set Δ upright and the quantity italic (Δp, Δt_h); a longer name stays upright', () => {
    expect(toMathML(nameNode('Δp'))).toContain('<mrow><mi mathvariant="normal">Δ</mi><mi>p</mi></mrow>');
    expect(toMathML(nameNode('Δt_h'))).toContain('<msub><mrow><mi mathvariant="normal">Δ</mi><mi>t</mi></mrow><mi>h</mi></msub>');
    expect(toMathML(nameNode('Δab'))).toContain('<mi mathvariant="normal">Δab</mi>');
  });
});

describe('complex results in polar form', () => {
  it('show the size and the angle for {polar}', () => {
    const block = equation('E := 120 V\nZ := (429.15 - 696.79j) Ω\nI := E/Z | mA {polar}')!;
    expect(plain(toText(block.lines.at(-1)!.rhs))).toBe('146,6 mA∠58,37°');
    const plainLine = equation('E := 120 V\nZ := (429.15 - 696.79j) Ω\nI := E/Z | mA')!;
    expect(plain(toText(plainLine.lines.at(-1)!.rhs))).toBe('(76,9+124,9j) mA');
  });
});

describe('values as written and read from tables', () => {
  const nl = String.fromCharCode(10);

  it('print a value given in the sheet with the places it was written with (0,1230 g, 6,5452 g)', () => {
    const lines = blocks(['m_1 := 0.1230 g', 'm_2 := 6.5452 g', 'm_3 := 1500 kg', 'm_4 := 2 g {decimals=2}'].join(nl)).flatMap((b) => (b.kind === 'equation' ? [plain(toText(b.lines.at(-1)!.rhs))] : []));
    expect(lines).toEqual(['0,1230 g', '6,5452 g', '1 500 kg', '2,00 g']);
  });

  it('print a value picked from a table as its column with the row, and put in the number in the format of the column', () => {
    const source = ['table Prvky:', '    | prvek | A [g/mol] {0.000} |', '    | Mn    | 54.938 |', '    | O     | 15.999 |', 'M := 3·pick(Prvky, "Mn").A + 4·pick(Prvky, "O").A'].join(nl);
    const block = equation(source)!;
    expect(block.lines.map((l) => plain(toText(l.rhs)))).toEqual(['3·A(Mn)+4·A(O)', '3·54,938 g/mol+4·15,999 g/mol', '228,8 g/mol']);
  });
});

describe('counting as on paper', () => {
  it('print n!, (n over k) and a function of one letter in italics', () => {
    const nl = String.fromCharCode(10);
    const block = equation(['n := 8', 'P(k) := nchoosek(n, k)·0.5^n', 'c := factorial(n)/factorial(3) + P(3)'].join(nl))!;
    const ml = toMathML(block.lines[0]!.rhs);
    expect(ml).toContain('<mi>n</mi><mo>!</mo>');
    expect(ml).toContain('<mi>P</mi>');
    const head = equation(['n := 8', 'C := nchoosek(n, 3)'].join(nl))!;
    expect(toMathML(head.lines[0]!.rhs)).toContain('<mrow><mo>(</mo><mtable><mtr><mtd><mi>n</mi></mtd></mtr><mtr><mtd><mn>3</mn></mtd></mtr></mtable><mo>)</mo></mrow>');
  });
});

describe('amounts of money', () => {
  it('keep their whole part, however few digits a value shows; a price per unit as usual', () => {
    const nl = String.fromCharCode(10);
    const source = ['LCC := 643221.4 USD·1', 'S := 1234567890 CZK·1', 'c := 0.123456 USD/kWh·1', 'L := 643221.4 m·1', 'D := 643221.4 USD·1 {digits=3}'].join(nl);
    const results = (money?: 'cents' | 'whole') => blocks(source, money).flatMap((b) => (b.kind === 'equation' ? [plain(toText(b.lines.at(-1)!.rhs))] : []));
    // To the cent as Czech books write amounts (F4 of the samples); in whole units when the sheet says so; a line's {digits} wins.
    expect(results()).toEqual(['643 221,40 USD', '1 234 567 890,00 CZK', '0,1235 USD/kWh', '643 200 m', '643 221 USD']);
    expect(results('whole')).toEqual(['643 221 USD', '1 234 567 890 CZK', '0,1235 USD/kWh', '643 200 m', '643 221 USD']);
  });
});

describe('resistances in parallel', () => {
  it('are written R_1 ∥ R_2, brackets kept where needed', () => {
    const nl = String.fromCharCode(10);
    const block = equation(['R_1 := 2 kΩ', 'R_2 := 500 Ω', 'R_3 := 3 kΩ', 'R := R_2 ∥ (R_1 + R_3)'].join(nl))!;
    expect(plain(toText(block.lines[0]!.rhs))).toContain('R_2∥(R_1+R_3)');
    expect(blockLatex(block)).toContain('\parallel');
  });
});
