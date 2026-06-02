import { EActivityType } from '@common/enums/activity-type.enum';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { IActivityEntity } from '@modules/operation-plan/interfaces/activity-entity.interface';

export type TStepActivityContext = {
  activityName: string;
  parentActivityName?: string;
  stepName?: string;
};

function isActivityContainer(entity: IActivityEntity): boolean {
  return String(entity?.type) === EActivityType.ACTIVITY;
}

function findStepContext(
  entities: IActivityEntity[] | undefined,
  stepId: number,
  parentActivityName?: string,
  grandparentActivityName?: string,
): TStepActivityContext | null {
  if (!entities?.length) {
    return null;
  }

  for (const entity of entities) {
    if (entity?.type === 'STEP' && entity?.item?.id === stepId) {
      return {
        activityName:
          parentActivityName ??
          entity.item?.name ??
          `Unknown Activity-of-step-${stepId}`,
        parentActivityName: grandparentActivityName,
        stepName: entity.item?.name,
      };
    }

    const entityName =
      isActivityContainer(entity) && entity?.item?.name
        ? entity.item.name
        : parentActivityName;

    const nextGrandparent = isActivityContainer(entity)
      ? parentActivityName
      : grandparentActivityName;

    if (entity.children?.length) {
      const found = findStepContext(
        entity.children,
        stepId,
        entityName,
        nextGrandparent,
      );
      if (found) {
        return found;
      }
    }
  }

  return null;
}

/**
 * Resolves the parent ACTIVITY name (and optional grandparent) for a step in section 4.
 */
export function resolveStepActivityContext(
  document: Pick<OperationPlan, 'sections'>,
  stepId: number,
): TStepActivityContext {
  const sectionsRaw = document.sections as unknown as
    | Map<string, { entities?: IActivityEntity[] }>
    | Record<string, { entities?: IActivityEntity[] }>
    | undefined;

  const entities =
    sectionsRaw instanceof Map
      ? (sectionsRaw.get('section4')?.entities as IActivityEntity[] | undefined)
      : (sectionsRaw?.section4?.entities as IActivityEntity[] | undefined);

  const found = findStepContext(entities, stepId);
  if (found) {
    return found;
  }

  return {
    activityName: `Step ${stepId}`,
  };
}
