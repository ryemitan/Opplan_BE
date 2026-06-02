import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { IActivityEntity } from '@modules/operation-plan/interfaces/activity-entity.interface';

export type TStepActivityContext = {
  activityName: string;
  parentActivityName?: string;
};

/**
 * Resolves a node's human label without depending on how the activity type is
 * encoded (string `'ACTIVITY'` vs the legacy numeric code). Prefers the
 * work-entity name, falling back to the node's description.
 */
function nodeLabel(entity: IActivityEntity): string | undefined {
  const name = entity?.item?.name;
  if (typeof name === 'string' && name.trim()) {
    return name.trim();
  }
  const desc = entity?.description;
  if (typeof desc === 'string' && desc.trim()) {
    return desc.trim();
  }
  return undefined;
}

function findStepContext(
  entities: IActivityEntity[] | undefined,
  stepId: number,
  ancestorLabel?: string,
): TStepActivityContext | null {
  if (!entities?.length) {
    return null;
  }

  for (const entity of entities) {
    if (entity?.type === 'STEP' && entity?.item?.id === stepId) {
      const stepDescription =
        typeof entity.description === 'string' && entity.description.trim()
          ? entity.description.trim()
          : entity.item?.name?.trim();
      return {
        activityName: stepDescription || `Step ${stepId}`,
        parentActivityName: ancestorLabel,
      };
    }

    if (entity.children?.length) {
      const found = findStepContext(
        entity.children,
        stepId,
        nodeLabel(entity) ?? ancestorLabel,
      );
      if (found) {
        return found;
      }
    }
  }

  return null;
}

/**
 * Resolves the COMPLETE_ACTIVITY audit context for a step in section 4:
 * - `activityName`: the completed step's own label (its `description`), used as
 *   the log Summary.
 * - `parentActivityName`: the nearest named ancestor that owns the step (the
 *   activity name), shown in the details.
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
