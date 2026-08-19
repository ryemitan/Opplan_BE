export enum EPdfType {
  OPERATIONAL_PLAN = 'operational_plan',
  // A plan built from a published template (2027+). Rendered from the builder's
  // own preview route, not the hardcoded legacy layout the other OP types use.
  OPERATIONAL_PLAN_FROM_TEMPLATE = 'operational_plan_from_template',
  OPERATIONAL_PLAN_VERSION = 'operational_plan_version',
  SUBSIDIARY_OPERATIONAL_PLAN = 'subsidiary_operational_plan',
  SUBSIDIARY_OPERATIONAL_PLAN_VERSION = 'subsidiary_operational_plan_version',
  DASHBOARD = 'dashboard',
}
