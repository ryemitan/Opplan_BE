import { matchesTierSearch, normalizeForSearch } from './tier-search.util';
import { EOrganizationalLayer } from '../../../common/enums/organizational-layer.enum';
import { ORGANIZATIONAL_LAYER_LABEL } from '../../../common/helpers/organizational-layer-label.helper';

/**
 * AOP-1234 follow-up bug — the Tiers list search did not match the
 * Organizational Layer column. The haystack was built from the raw enum token
 * (`function_reporting_to_l1`) instead of the label the screen renders
 * (`Function Reporting to L1 Function`), so a user typing what they saw produced
 * a needle LONGER than the haystack. Three of the four layers were unsearchable;
 * only `Individual Contributor` worked, because it is the one layer whose token
 * happens to humanise to exactly its label.
 */
describe('matchesTierSearch', () => {
  const tier = (
    organizationalLayer: EOrganizationalLayer,
    name = 'Tier X',
  ) => ({ name, organizationalLayer });

  describe('the reported bug', () => {
    it('matches a layer by its full display label', () => {
      // BA report #1: this returned "No Search Results" for both tiers carrying
      // the layer, because the token haystack lacked the trailing "Function".
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.FUNCTION_REPORTING_TO_L1),
          'Function Reporting to L1 Function',
        ),
      ).toBe(true);
    });

    it('matches a layer label containing punctuation', () => {
      // BA report #2: the "/" can never appear in an enum token, so the old
      // haystack ("executive enterprise") could not contain this needle.
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.EXECUTIVE_ENTERPRISE),
          'Executive/Enterprise',
        ),
      ).toBe(true);
    });

    it('matches the parenthesised label the BA did not report', () => {
      // Broken for the same reason, just untested: "(L1)" is not in the token.
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE),
          'Function Reporting to Executive (L1)',
        ),
      ).toBe(true);
    });
  });

  it('matches every organizational layer by its rendered label', () => {
    // The exhaustive guard: every layer must be reachable by the exact string
    // the column shows. A new layer with a stale label fails right here.
    for (const layer of Object.values(EOrganizationalLayer)) {
      expect(
        matchesTierSearch(tier(layer), ORGANIZATIONAL_LAYER_LABEL[layer]),
      ).toBe(true);
    }
  });

  it('does not match a layer a tier does not hold', () => {
    // Guards the obvious mutation: a matcher that returns true unconditionally
    // would pass every case above.
    expect(
      matchesTierSearch(
        tier(EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR),
        'Executive/Enterprise Level (L0)',
      ),
    ).toBe(false);
  });

  describe('back-compat — needles that worked before the fix', () => {
    it('still matches a partial layer term', () => {
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE),
          'reporting to executive',
        ),
      ).toBe(true);
    });

    it('still matches by tier name', () => {
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR, 'Tier 2.5'),
          'Tier 2',
        ),
      ).toBe(true);
    });
  });

  it('matches the raw enum token', () => {
    // NOT back-compat — the old matcher failed this too (needle
    // `executive_enterprise` vs haystack `executive enterprise`). It falls out
    // of normalising both sides, and is worth pinning because every layer's
    // folded token is a substring of its folded label, which is what makes the
    // new haystack strictly more permissive than the old one.
    for (const layer of Object.values(EOrganizationalLayer)) {
      expect(matchesTierSearch(tier(layer), layer)).toBe(true);
    }
  });

  describe('punctuation and case handling', () => {
    it('matches a tier name ignoring punctuation', () => {
      // The smaller latent version of the same bug: the seeded tiers include
      // "Kate - Tier 3", which the raw-substring match missed for "Kate Tier 3".
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.FUNCTION_REPORTING_TO_L1, 'Kate - Tier 3'),
          'Kate Tier 3',
        ),
      ).toBe(true);
    });

    it('is case-insensitive on both halves', () => {
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.EXECUTIVE_ENTERPRISE, 'Tier 1'),
          'eXeCuTiVe/eNtErPrIsE',
        ),
      ).toBe(true);
    });

    it('matches the parenthetical level code on its own', () => {
      // Falls out of normalisation rather than being special-cased: "L1" hits
      // both layers whose label carries it.
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE),
          'L1',
        ),
      ).toBe(true);
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.FUNCTION_REPORTING_TO_L1),
          'L1',
        ),
      ).toBe(true);
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR),
          'L1',
        ),
      ).toBe(false);
    });

    it('tolerates surrounding and repeated whitespace', () => {
      expect(
        matchesTierSearch(
          tier(EOrganizationalLayer.FUNCTION_REPORTING_TO_L1),
          '  Function   Reporting  to  L1  ',
        ),
      ).toBe(true);
    });
  });

  it('treats an empty or punctuation-only term as matching everything', () => {
    // The service only calls this when a term is present, but "no usable term"
    // must never collapse the list to zero rows.
    expect(
      matchesTierSearch(
        tier(EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR),
        '   ',
      ),
    ).toBe(true);
    expect(
      matchesTierSearch(
        tier(EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR),
        '///',
      ),
    ).toBe(true);
  });
});

describe('normalizeForSearch', () => {
  it.each([
    ['Executive/Enterprise Level (L0)', 'executive enterprise level l0'],
    ['Function Reporting to L1 Function', 'function reporting to l1 function'],
    ['function_reporting_to_l1', 'function reporting to l1'],
    ['Kate - Tier 3', 'kate tier 3'],
    ['  padded  ', 'padded'],
    ['Tier 2.5', 'tier 2 5'],
  ])('folds %j to %j', (input, expected) => {
    expect(normalizeForSearch(input)).toBe(expected);
  });
});
