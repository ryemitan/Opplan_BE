import { DiffResult } from '@common/interfaces/operation-plan.interface';

export const removeEmptyValuesFromObject = (object: object) => {
  const result = {};

  Object.entries(object).forEach(([key, value]) => {
    if (value || value === false) {
      result[key] = value;
    }
  });

  return result;
};

export const removeDuplicatesFromObjectArrays = (obj: object): object => {
  const result = {};

  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      result[key] = {};
      for (const innerKey in obj[key]) {
        if (obj[key].hasOwnProperty(innerKey)) {
          result[key][innerKey] = [...new Set(obj[key][innerKey])];
        }
      }
    }
  }

  return result;
};

export const compareObjects = (
  obj1: object,
  obj2: object,
  path: string = '',
): DiffResult[] => {
  const diffs: DiffResult[] = [];

  const keys = new Set([
    ...Object.keys(obj1 || {}),
    ...Object.keys(obj2 || {}),
  ]);

  for (const key of keys) {
    if (
      [
        'id',
        '_id',
        'uid',
        'rowId',
        'createdAt',
        'updatedAt',
        'mainOpPlanId',
        // Copy-only fork-time snapshot (AOP-3677): never present on the main
        // plan, so comparing it would spuriously flag every copy as differing.
        'baseSections',
        'onEdit',
        'pdfFilename',
        'changedByUser',
        'createdByUser',
        'approvedByUser',
        'opPlanHTML',
        'lexicalDocument',
        'copies',
        'isConflictsResolved',
        'lastTimeResolved',
        'textStyle',
        'textFormat',
        'publishedAt',
        'approvalDates',
        'direction',
        'objectviesActivitiesHierarchy',
        'isArchived',
        'archivedAt',
        'archivedByUserId',
        'archiveReason',
        'exemptFromAutoArchive',
      ].includes(key)
    ) {
      continue;
    }

    const fullPath = path ? `${path}.${key}` : key;

    const valueInMain = obj1 ? obj1[key] : undefined;
    const valueInCopy = obj2 ? obj2[key] : undefined;

    if (
      typeof valueInMain === 'object' &&
      typeof valueInCopy === 'object' &&
      valueInMain &&
      valueInCopy
    ) {
      diffs.push(...compareObjects(valueInMain, valueInCopy, fullPath));
    } else if (
      valueInMain !== valueInCopy &&
      !(valueInMain === undefined && valueInCopy === null)
    ) {
      diffs.push({
        path: fullPath,
        valueInMain,
        valueInCopy,
      });
    }
  }

  return diffs;
};
