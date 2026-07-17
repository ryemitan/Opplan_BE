export enum EOperationPlanEntityType {
  DEPARTMENT = 'Department',
  DIVISION = 'Division',
  SUBSIDIARY = 'Subsidiary',
}

export enum EOperationPlanFilter {
  ACTIVE = 'active',
  PREVIOUS = 'previous',
  ARCHIVED = 'archived',
}

export enum EOperationPlanAdminTab {
  MY_OP_PLANS = 'my_op_plans',
  OTHER_OP_PLANS = 'other_op_plans',
}

export enum EOperationPlanSubsectionEntityType {
  INITIATIVE = 1, //'INITIATIVE',
  PROGRAMME = 2, //'PROGRAMME',
  PROJECT = 3, //'PROJECT',
  ACTIVITY = 4, //'ACTIVITY' || 'KEY_ACTIVITY',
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
  ADD_FIELD = 'addField',
}

export enum EOpPlanObjectivesType {
  STRATEGIC_OBJECTIVE = 'strategical_objective',
  DIVISIONAL_OBJECTIVE = 'divisional_objective',
  DEPARTMENTAL_OBJECTIVE = 'departmental_objective',
}

export enum EOperationPlanSSEEventsType {
  'ACTIVE_UPDATERS' = 'ACTIVE_UPDATERS',
  'MAIN_DOCUMENT_UPDATED' = 'MAIN_DOCUMENT_UPDATED',
  'COMMENTS_UPDATED' = 'COMMENTS_UPDATED',
}
