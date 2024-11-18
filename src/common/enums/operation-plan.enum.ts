export enum EOperationPlanEntityType {
  DEPARTMENT = 'Department',
  DIVISION = 'Division',
}

export enum EOperationPlanFilter {
  ACTIVE = 'active',
  PREVIOUS = 'previous',
}

export enum EOperationPlanSubsectionEntityType {
  ACTIVITY = 'ACTIVITY',
  INITIATIVE = 'INITIATIVE',
  PROGRAMME = 'PROGRAMME',
  UNIT = 'UNIT',
  DEPARTMENT = 'DEPARTMENT',
  STEP = 'STEP',
}

export enum StepEntityTargetType {
  DATE = 'date',
  CURRENCY = 'currency',
  NUMBER = 'number',
  PERCENTAGE = 'percentage',
  TEXT = 'text',
}

export enum ESectionContentType {
  SUBSECTION = 'subsection',
  DESCRIPTION = 'description',
}

export enum EOpPlanObjectivesType {
  STRATEGIC_OBJECTIVE = 'strategical_objective',
  DIVISIONAL_OBJECTIVE = 'divisional_objective',
  DEPARTMENTAL_OBJECTIVE = 'departmental_objective',
}

export enum EOperationPlanSSEEventsType {
  'ACTIVE_UPDATERS' = 'ACTIVE_UPDATERS',
  'MAIN_DOCUMENT_UPDATED' = 'MAIN_DOCUMENT_UPDATED',
}
