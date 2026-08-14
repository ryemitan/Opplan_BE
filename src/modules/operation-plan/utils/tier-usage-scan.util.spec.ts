import { collectTierTrackingIds } from './tier-usage-scan.util';

const collect = (sections: unknown): number[] => {
  const out = new Set<number>();
  collectTierTrackingIds(sections, out);
  return [...out].sort((a, b) => a - b);
};

describe('collectTierTrackingIds', () => {
  it('collects tier ids across any section key and any nesting depth', () => {
    // Mirrors the real stored shape (see the local-Mongo probe): tags sit under
    // a fixed key (`section4`), a template-driven section GUID, at the top level,
    // one level deep, and two levels deep — with multi-tag arrays.
    const sections = {
      section4: {
        entities: [
          { tierTrackingLevel: [{ id: 1, title: 'Tier 1', uid: 'a' }] },
          {
            children: [
              { tierTrackingLevel: [{ id: 2, title: 'Tier 2', uid: 'b' }] },
              {
                children: [
                  {
                    tierTrackingLevel: [
                      { id: 3, title: 'Tier 2.5', uid: 'c' },
                      { id: 4, title: 'Tier 3', uid: 'd' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      // A template-driven section keyed by GUID, not `section4`.
      '54c0c5f1-5a31-4115-9ebf-e8c163797494': {
        entities: [{ tierTrackingLevel: [{ id: 7, uid: 'e' }] }],
      },
    };

    expect(collect(sections)).toEqual([1, 2, 3, 4, 7]);
  });

  it('ignores empty, malformed, and non-numeric tier tags', () => {
    const sections = {
      section1: {
        entities: [
          { tierTrackingLevel: [] }, // empty array
          { tierTrackingLevel: [{ title: 'no id', uid: 'x' }] }, // missing id
          { tierTrackingLevel: [{ id: '5', uid: 'y' }] }, // string id, not a tier match
          { tierTrackingLevel: null }, // null, not an array
          { name: 'no tier here' },
        ],
      },
    };

    expect(collect(sections)).toEqual([]);
  });

  it('is null-safe and dedupes repeated ids', () => {
    expect(collect(null)).toEqual([]);
    expect(collect(undefined)).toEqual([]);
    expect(
      collect({
        a: { entities: [{ tierTrackingLevel: [{ id: 2 }] }] },
        b: { entities: [{ tierTrackingLevel: [{ id: 2 }] }] },
      }),
    ).toEqual([2]);
  });
});
