import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import { organizationalLayerLabel } from '@common/helpers/organizational-layer-label.helper';

/** The fields the tier-list search reads. Kept structural so the matcher is testable without a model instance. */
export interface TierSearchable {
  name: string;
  organizationalLayer: EOrganizationalLayer;
}

/**
 * Fold a string into its comparable form: lower-cased, with every run of
 * non-alphanumeric characters collapsed to a single space.
 *
 * This is what makes the layer labels searchable at all. Typing what the screen
 * shows has to match, and those labels carry punctuation the enum token cannot
 * (`Executive/Enterprise Level (L0)`), so comparing raw strings fails on the
 * slash and on the parentheses. Normalising both sides also means the raw enum
 * token still matches — `function_reporting_to_l1` folds to
 * `function reporting to l1`, a substring of the folded label.
 */
export const normalizeForSearch = (value: string): string =>
  (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Case- and punctuation-insensitive substring match of `term` against a tier's
 * name or its **rendered** organizational-layer label.
 *
 * Matching the rendered label, not the enum token, is the fix for the AOP-1234
 * follow-up bug: the token is missing words the label carries (`Function`,
 * `Level (L0)`, `(L1)`), so a user typing the label produced a needle longer
 * than the haystack and three of the four layers were unsearchable. Only
 * `Individual Contributor` worked, because it is the one layer whose token
 * humanises to exactly its label.
 *
 * An empty or whitespace-only term matches everything — the caller only invokes
 * this when a term is present, and "no term" must never mean "no rows".
 */
export const matchesTierSearch = (
  tier: TierSearchable,
  term: string,
): boolean => {
  const needle = normalizeForSearch(term);
  if (!needle) {
    return true;
  }
  return (
    normalizeForSearch(tier.name).includes(needle) ||
    normalizeForSearch(
      organizationalLayerLabel(tier.organizationalLayer),
    ).includes(needle)
  );
};
