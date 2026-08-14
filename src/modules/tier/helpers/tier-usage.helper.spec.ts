import {
  computeTierCapabilityFlags,
  TierUsageInput,
} from './tier-usage.helper';

const baseInput = (
  overrides: Partial<TierUsageInput> = {},
): TierUsageInput => ({
  isRetired: false,
  opChildIds: [1],
  objectiveLinkTotal: 0,
  objectiveLinkActive: 0,
  opTierIdsInUseAnyYear: new Set<number>(),
  opTierIdsInUseActiveYear: new Set<number>(),
  ...overrides,
});

describe('computeTierCapabilityFlags', () => {
  it('counts objective links and OP usage for a tier', () => {
    // Fully unlinked/unused → editable, deletable, retirable.
    expect(computeTierCapabilityFlags(baseInput())).toEqual({
      canEdit: true,
      canDelete: true,
      canRetire: true,
    });

    // A linked objective (any status) blocks edit/delete; an *active* one also
    // blocks retire.
    expect(
      computeTierCapabilityFlags(
        baseInput({ objectiveLinkTotal: 3, objectiveLinkActive: 2 }),
      ),
    ).toEqual({ canEdit: false, canDelete: false, canRetire: false });

    // All linked objectives retired (active = 0) → edit/delete still blocked by
    // the historic link, but retire is allowed.
    expect(
      computeTierCapabilityFlags(
        baseInput({ objectiveLinkTotal: 3, objectiveLinkActive: 0 }),
      ),
    ).toEqual({ canEdit: false, canDelete: false, canRetire: true });

    // OP usage in a current/future year blocks both delete (any-year) and
    // retire (active-year).
    expect(
      computeTierCapabilityFlags(
        baseInput({
          opChildIds: [2],
          opTierIdsInUseAnyYear: new Set([2]),
          opTierIdsInUseActiveYear: new Set([2]),
        }),
      ),
    ).toEqual({ canEdit: false, canDelete: false, canRetire: false });

    // OP usage only in a past year: blocks edit/delete (any-year) but not retire
    // (active-year set is empty).
    expect(
      computeTierCapabilityFlags(
        baseInput({
          opChildIds: [2],
          opTierIdsInUseAnyYear: new Set([2]),
          opTierIdsInUseActiveYear: new Set<number>(),
        }),
      ),
    ).toEqual({ canEdit: false, canDelete: false, canRetire: true });

    // A tier whose op-child id is not in either usage set is unaffected.
    expect(
      computeTierCapabilityFlags(
        baseInput({
          opChildIds: [9],
          opTierIdsInUseAnyYear: new Set([1, 2, 3]),
          opTierIdsInUseActiveYear: new Set([1, 2, 3]),
        }),
      ),
    ).toEqual({ canEdit: true, canDelete: true, canRetire: true });
  });

  it('freezes a retired tier: no edit, delete, or retire', () => {
    expect(
      computeTierCapabilityFlags(
        baseInput({
          isRetired: true,
          // Even with zero linkage/usage, a retired tier stays frozen.
          objectiveLinkTotal: 0,
          objectiveLinkActive: 0,
        }),
      ),
    ).toEqual({ canEdit: false, canDelete: false, canRetire: false });
  });
});
