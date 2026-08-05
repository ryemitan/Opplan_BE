export enum ETemplateTitleToken {
  CURRENT_YEAR = 'CURRENT_YEAR',
  FUTURE_YEAR = 'FUTURE_YEAR',
  ORG_FULL_NAME = 'ORG_FULL_NAME',
  ORG_SHORT_NAME = 'ORG_SHORT_NAME',
  ENTITY_TYPE = 'ENTITY_TYPE',
  // The comma-joined short names of the organizational entities assigned to a
  // Work Programmes pillar/objective. Valid only inside a pillar-table label;
  // resolved at OP-plan creation (AOP-6181).
  ASSIGNED_ENTITY_SHORT_NAMES = 'ASSIGNED_ENTITY_SHORT_NAMES',
}
