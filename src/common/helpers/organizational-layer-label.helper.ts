import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';

/**
 * The product wording for each organizational layer — the exact strings the
 * Tiers screen renders in its "Organizational Layer" column.
 *
 * **This is a second copy of FE display copy.** The first lives in
 * `operation-plan-fe/src/app/i18n/locales/en/tier.ts` under
 * `tier.organizationalLayers`, and the two must move together: the tier list
 * search matches a user-typed term against these labels server-side (the wire
 * only carries the raw enum), so a divergence silently stops the Tiers search
 * finding rows by their layer — which is the bug this map exists to fix.
 *
 * `satisfies Record<EOrganizationalLayer, string>` is load-bearing: a new layer
 * added to the enum without a label here is a compile error rather than a layer
 * that quietly becomes unsearchable.
 */
export const ORGANIZATIONAL_LAYER_LABEL = {
  [EOrganizationalLayer.EXECUTIVE_ENTERPRISE]:
    'Executive/Enterprise Level (L0)',
  [EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE]:
    'Function Reporting to Executive (L1)',
  [EOrganizationalLayer.FUNCTION_REPORTING_TO_L1]:
    'Function Reporting to L1 Function',
  [EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR]: 'Individual Contributor',
} as const satisfies Record<EOrganizationalLayer, string>;

/**
 * The rendered label for a layer. Falls back to the raw value for a row holding
 * something outside the enum (only reachable if the DB enum and the TS enum ever
 * drift), so search degrades to the old token behaviour instead of throwing.
 */
export const organizationalLayerLabel = (layer: EOrganizationalLayer): string =>
  ORGANIZATIONAL_LAYER_LABEL[layer] ?? String(layer ?? '');
