import { Penalty } from './entities/solve.entity';
import {
  DNF,
  type Result,
  aggregate,
  averageOf,
  compareResults,
  computeStats,
  effectiveResult,
  meanOf,
  rolling,
  trimCount,
} from './stats';

const ok = (timeMs: number) => ({ timeMs, penalty: Penalty.None });
const plus2 = (timeMs: number) => ({ timeMs, penalty: Penalty.PlusTwo });
const dnf = (timeMs = 9999) => ({ timeMs, penalty: Penalty.Dnf });

describe('effectiveResult', () => {
  it('applies penalties without touching the raw time', () => {
    expect(effectiveResult(ok(12_340))).toBe(12_340);
    expect(effectiveResult(plus2(12_340))).toBe(14_340);
    expect(effectiveResult(dnf(12_340))).toBe(DNF);
  });
});

describe('compareResults', () => {
  it('ranks DNF after any time', () => {
    expect(compareResults(DNF, 999_999)).toBe(1);
    expect(compareResults(1, DNF)).toBe(-1);
    expect(compareResults(DNF, DNF)).toBe(0);
    expect(compareResults(5, 7)).toBe(-1);
  });
});

describe('trimCount', () => {
  it('trims ceil(5%) per side', () => {
    expect([5, 12, 50, 100].map(trimCount)).toEqual([1, 1, 3, 5]);
  });
});

describe('meanOf / averageOf', () => {
  it('mo3 is DNF if any solve is DNF', () => {
    expect(meanOf([10_000, 11_000, 12_000])).toBe(11_000);
    expect(meanOf([10_000, DNF, 12_000])).toBe(DNF);
  });

  it('ao5 drops best and worst (WCA example)', () => {
    // 10.00 11.00 12.00 13.00 50.00 -> mean(11, 12, 13) = 12.00
    expect(averageOf([10_000, 11_000, 12_000, 13_000, 50_000])).toBe(12_000);
  });

  it('ao5 tolerates one DNF as the worst result', () => {
    expect(averageOf([10_000, DNF, 12_000, 13_000, 11_000])).toBe(12_000);
  });

  it('ao5 with two DNFs is DNF', () => {
    expect(averageOf([10_000, DNF, 12_000, DNF, 11_000])).toBe(DNF);
  });

  it('rounds to the nearest millisecond', () => {
    expect(averageOf([1, 1, 2, 2, 2])).toBe(2); // mean(1,2,2) = 1.667 -> 2
  });

  it('aggregate picks mean for size 3 and average otherwise', () => {
    expect(aggregate([1_000, 2_000, 30_000])).toBe(11_000);
    expect(aggregate([1_000, 2_000, 3_000, 4_000, 30_000])).toBe(3_000);
  });
});

describe('rolling', () => {
  it('is null until the first full window', () => {
    expect(rolling([1_000, 2_000, 3_000, 4_000, 5_000, 6_000], 5)).toEqual([
      null,
      null,
      null,
      null,
      3_000,
      4_000,
    ]);
  });
});

describe('computeStats', () => {
  it('returns nulls for an empty puzzle', () => {
    const s = computeStats([]);
    expect(s).toMatchObject({ count: 0, dnfCount: 0, mean: null });
    expect(s.best.single).toBeNull();
    expect(s.current.ao5).toBeNull();
  });

  it('never treats a DNF as the best single', () => {
    const s = computeStats([dnf(1_000), ok(15_000), plus2(12_000)]);
    expect(s.best.single).toBe(14_000);
    expect(s.current.single).toBe(14_000);
    expect(s.dnfCount).toBe(1);
    expect(s.mean).toBe(14_500);
  });

  it('reports DNF as best single only when every solve is DNF', () => {
    expect(computeStats([dnf(), dnf()]).best.single).toBe(DNF);
  });

  it('computes current and best averages over chronological solves', () => {
    // Times improve: the last five are the best ao5.
    const times = [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9].map((s) => ok(s * 1000));
    const s = computeStats(times);
    expect(s.count).toBe(12);
    expect(s.current.ao5).toBe(11_000); // 13 12 11 10 9 -> mean(12, 11, 10)
    expect(s.best.ao5).toBe(11_000);
    expect(s.current.ao12).toBe(14_500); // drop 20 and 9 -> mean(19..10)
    expect(s.best.mo3).toBe(10_000);
    expect(s.current.ao50).toBeNull();
  });

  it('keeps an earlier best average when recent solves get worse', () => {
    const s = computeStats([10, 10, 10, 10, 10, 30, 30, 30, 30, 30].map((t) => ok(t * 1000)));
    expect(s.best.ao5).toBe(10_000);
    expect(s.current.ao5).toBe(30_000);
  });

  it('a DNF average is never better than a finished one', () => {
    const s = computeStats([
      ok(10_000),
      ok(10_000),
      ok(10_000),
      ok(10_000),
      ok(10_000),
      dnf(),
      dnf(),
    ]);
    expect(s.current.ao5).toBe(DNF);
    expect(s.best.ao5).toBe(10_000);
  });
});

describe('rolling (incremental window) matches the definition', () => {
  // Deterministic PRNG so failures are reproducible.
  let seed = 1234;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;
    return seed / 2 ** 32;
  };

  it.each([3, 5, 12, 50, 100])('size %i over random results with DNFs and ties', (size) => {
    for (let run = 0; run < 20; run++) {
      const results: Result[] = Array.from({ length: 150 }, () =>
        rand() < 0.08 ? DNF : 8_000 + Math.floor(rand() * 40) * 100,
      );
      const expected = results.map((_, i) =>
        i + 1 < size ? null : aggregate(results.slice(i + 1 - size, i + 1)),
      );
      expect(rolling(results, size)).toEqual(expected);
    }
  });
});
