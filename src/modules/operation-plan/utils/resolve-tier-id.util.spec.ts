import { resolveTierId, resolveObjectiveTierId } from './resolve-tier-id.util';

/**
 * AOP-6963 — the rollup tier resolver. Mirrors the four-boolean logic on a
 * single `tier_id`: matches a `tierTrackingLevel` snapshot title against the
 * op-title → tier.id map, first hit wins, unknown/empty → null.
 */
describe('resolveTierId', () => {
  // Legacy op-child titles → their seeded tier ids, plus a created tier.
  const map = new Map<string, number>([
    ['Tier 1', 1],
    ['Tier 2', 2],
    ['Tier 2.5', 3],
    ['Tier 3', 4],
    ['Regional Tier', 42],
  ]);

  it('resolves tier titles to tier ids and null for unknown', () => {
    // Legacy tiers map 1:1 (parity with the boolean columns).
    expect(resolveTierId([{ title: 'Tier 1' }], map)).toBe(1);
    expect(resolveTierId([{ title: 'Tier 2' }], map)).toBe(2);
    expect(resolveTierId([{ title: 'Tier 2.5' }], map)).toBe(3);
    expect(resolveTierId([{ title: 'Tier 3' }], map)).toBe(4);

    // An admin-created tier resolves to its own id.
    expect(resolveTierId([{ title: 'Regional Tier' }], map)).toBe(42);

    // Unknown / empty / missing → null (the boolean "no count" equivalent).
    expect(resolveTierId([{ title: 'Ghost Tier' }], map)).toBeNull();
    expect(resolveTierId([], map)).toBeNull();
    expect(resolveTierId(undefined, map)).toBeNull();
    expect(resolveTierId([{}], map)).toBeNull();
  });

  it('returns the first known tier when several snapshots are present', () => {
    // Single active tier per record: an unknown tag is skipped, the known one wins.
    expect(
      resolveTierId([{ title: 'Ghost Tier' }, { title: 'Tier 2' }], map),
    ).toBe(2);
  });
});

describe('resolveObjectiveTierId', () => {
  // Objective-type assessment_level.id → managed tier.id (legacy 5/6/7 + a
  // created tier's objective child).
  const idToTierId = new Map<number, number>([
    [5, 1],
    [6, 2],
    [7, 3],
    [42, 15],
  ]);

  it('resolves an objective child tier id up to its managed tier id', () => {
    // Legacy objective children lift to their seeded tier ids.
    expect(resolveObjectiveTierId(5, idToTierId)).toBe(1);
    expect(resolveObjectiveTierId(6, idToTierId)).toBe(2);
    expect(resolveObjectiveTierId(7, idToTierId)).toBe(3);

    // A created tier's objective child lifts to its own tier id.
    expect(resolveObjectiveTierId(42, idToTierId)).toBe(15);

    // Unknown / null / undefined → null (no managed tier).
    expect(resolveObjectiveTierId(999, idToTierId)).toBeNull();
    expect(resolveObjectiveTierId(null, idToTierId)).toBeNull();
    expect(resolveObjectiveTierId(undefined, idToTierId)).toBeNull();
  });
});
