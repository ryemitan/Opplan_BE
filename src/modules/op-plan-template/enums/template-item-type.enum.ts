export enum ETemplateItemType {
  SUBSECTION = 'subsection',
  TEXT_AREA = 'textArea',
  TABLE = 'table',
  BUDGET = 'budget',
  KEY_PROCESSES = 'keyProcesses',
  OP_PLAN_ELEMENTS = 'opPlanElements',
  MANPOWER_TABLE = 'manpowerTable',
  RISKS_MITIGANTS_TABLE = 'risksMitigantsTable',
  WORK_PROGRAMMES = 'workProgrammes',
  ADD_FIELD = 'addField',
}

/**
 * Element types that may be visible for Subsidiary OP Plans (AOP-6736).
 * OP Plan Elements, Manpower Table and Budget are incompatible — their
 * `visibleForSubsidiary` flag is locked to No on the FE and rejected here
 * when sent true. Single-sourced beside the enum so the save-time validators
 * and the future OP-builder subsidiary filter share one classification.
 */
export const SUBSIDIARY_COMPATIBLE_ITEM_TYPES: ReadonlySet<ETemplateItemType> =
  new Set([
    ETemplateItemType.SUBSECTION,
    ETemplateItemType.TEXT_AREA,
    ETemplateItemType.TABLE,
    ETemplateItemType.KEY_PROCESSES,
    ETemplateItemType.WORK_PROGRAMMES,
    ETemplateItemType.RISKS_MITIGANTS_TABLE,
    ETemplateItemType.ADD_FIELD,
  ]);
