import { csvField, toCsvRow } from './csv';
import { Penalty, Solve } from './entities/solve.entity';
import { SCRAMBLE_PATTERN } from './puzzles';

describe('csvField', () => {
  it('quotes separators, quotes and newlines', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line\nbreak')).toBe('"line\nbreak"');
    expect(csvField(42)).toBe('42');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(csvField('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvField('+1')).toBe("'+1");
    expect(csvField('-1')).toBe("'-1");
    expect(csvField('@cmd')).toBe("'@cmd");
  });
});

describe('toCsvRow', () => {
  it('writes result, raw time and penalty', () => {
    const solve = Object.assign(new Solve(), {
      puzzle: '333',
      timeMs: 12_345,
      penalty: Penalty.PlusTwo,
      scramble: "R U R'",
      createdAt: new Date('2026-01-02T03:04:05.000Z'),
    });
    expect(toCsvRow(solve, 7)).toBe("7,333,14.345,12.345,plus2,R U R',2026-01-02T03:04:05.000Z");
  });
});

describe('SCRAMBLE_PATTERN', () => {
  it.each(["R U R' U'", 'F2', "Rw U2 Fw' D", "3Rw2 3Uw' L"])('accepts %s', (s) => {
    expect(SCRAMBLE_PATTERN.test(s)).toBe(true);
  });

  it.each(['', ' R', 'R  U', 'R U ', 'X', "R''", '4Rw', '=1+1', 'R\nU'])('rejects %j', (s) => {
    expect(SCRAMBLE_PATTERN.test(s)).toBe(false);
  });
});
