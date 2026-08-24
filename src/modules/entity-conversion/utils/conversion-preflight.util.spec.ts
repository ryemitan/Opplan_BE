import {
  computeMissingOpPlanYears,
  CONVERSION_PREFLIGHT_EARLIEST_YEAR,
} from './conversion-preflight.util';

describe('computeMissingOpPlanYears', () => {
  const CURRENT_YEAR = 2026;

  it('lists missing years between 2024 and the current year', () => {
    // 2024 present, 2025 + 2026 missing.
    expect(computeMissingOpPlanYears([2024], CURRENT_YEAR)).toEqual([
      2025, 2026,
    ]);
  });

  it('returns an empty list when every year is covered', () => {
    expect(computeMissingOpPlanYears([2024, 2025, 2026], CURRENT_YEAR)).toEqual(
      [],
    );
  });

  it('returns the whole window when the entity has no plans at all', () => {
    expect(computeMissingOpPlanYears([], CURRENT_YEAR)).toEqual([
      2024, 2025, 2026,
    ]);
  });

  it('ignores years before the window floor', () => {
    // A 2023 plan does not cover 2024 — the floor is exclusive of earlier years.
    expect(computeMissingOpPlanYears([2023], CURRENT_YEAR)).toEqual([
      2024, 2025, 2026,
    ]);
  });

  it('ignores future-year plans beyond the current year', () => {
    // A 2027 plan is not part of the check and must not mask a 2026 gap.
    expect(computeMissingOpPlanYears([2024, 2025, 2027], CURRENT_YEAR)).toEqual(
      [2026],
    );
  });

  it('returns years in ascending order', () => {
    expect(computeMissingOpPlanYears([2025], CURRENT_YEAR)).toEqual([
      2024, 2026,
    ]);
  });

  it('tolerates duplicate and string-shaped years from the Mongo distinct read', () => {
    expect(
      computeMissingOpPlanYears(
        [2024, 2024, '2025' as unknown as number],
        CURRENT_YEAR,
      ),
    ).toEqual([2026]);
  });

  it('covers only the floor year when the current year is the floor', () => {
    expect(
      computeMissingOpPlanYears([], CONVERSION_PREFLIGHT_EARLIEST_YEAR),
    ).toEqual([CONVERSION_PREFLIGHT_EARLIEST_YEAR]);
  });

  it('returns an empty list when the current year predates the floor', () => {
    expect(
      computeMissingOpPlanYears([], CONVERSION_PREFLIGHT_EARLIEST_YEAR - 1),
    ).toEqual([]);
  });

  it('pins the AC-mandated window floor', () => {
    expect(CONVERSION_PREFLIGHT_EARLIEST_YEAR).toBe(2024);
  });
});
