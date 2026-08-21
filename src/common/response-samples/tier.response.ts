import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import { TIER_ERROR_VOCABULARY } from '@common/error-vocabularies/tier.error.vocabulary';

/** Example single-tier read model for Swagger. */
export const tierEntitySample = {
  id: 2,
  name: 'Tier 2',
  organizationalLayer: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
  isRetired: false,
  createdAt: '2026-08-10T12:00:00.000Z',
  updatedAt: '2026-08-10T12:00:00.000Z',
  canEdit: false,
  canDelete: false,
  canRetire: false,
};

/** Example `GET /v1/tier` envelope for Swagger. */
export const tierListSample = {
  rows: [tierEntitySample],
  count: 4,
  activeCount: 4,
  retiredCount: 0,
};

/** Example 404 body for an unknown tier id. */
export const tierNotFoundSample = {
  status: 404,
  description: 'Tier not found',
  schema: { example: TIER_ERROR_VOCABULARY.TIER_NOT_FOUND },
};
