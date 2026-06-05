import { CLUSTER_ERROR_VOCABULARY } from '@common/error-vocabularies/cluster.error.vocabulary';

export const MAX_CLUSTER_HIERARCHY_DEPTH = 5;

export type TReportingToValidationResult =
  | { isValid: true }
  | { isValid: false; errorCode: number; message: string };

export type TClusterParentLink = {
  id: number;
  reportingToClusterId: number | null;
};

export function buildParentMap(
  links: TClusterParentLink[],
): Map<number, number | null> {
  return new Map(links.map((c) => [c.id, c.reportingToClusterId]));
}

export function collectDescendantClusterIds(
  rootId: number,
  parentByChildId: Map<number, number | null>,
): Set<number> {
  const childrenByParent = new Map<number, number[]>();
  for (const [childId, parentId] of parentByChildId) {
    if (parentId == null) {
      continue;
    }
    const siblings = childrenByParent.get(parentId) ?? [];
    siblings.push(childId);
    childrenByParent.set(parentId, siblings);
  }

  const descendants = new Set<number>();
  const queue = [...(childrenByParent.get(rootId) ?? [])];

  while (queue.length) {
    const current = queue.shift()!;
    if (descendants.has(current)) {
      continue;
    }
    descendants.add(current);
    queue.push(...(childrenByParent.get(current) ?? []));
  }

  return descendants;
}

export function computeDepth(
  clusterId: number,
  parentByChildId: Map<number, number | null>,
): number {
  let depth = 1;
  const visited = new Set<number>();
  let currentId: number | null = clusterId;

  while (currentId != null) {
    if (visited.has(currentId)) {
      return depth;
    }
    visited.add(currentId);
    const parentId = parentByChildId.get(currentId) ?? null;
    if (parentId == null) {
      break;
    }
    depth += 1;
    currentId = parentId;
  }

  return depth;
}

export function computeSubtreeHeight(
  clusterId: number,
  parentByChildId: Map<number, number | null>,
): number {
  const rootDepth = computeDepth(clusterId, parentByChildId);
  const descendants = collectDescendantClusterIds(clusterId, parentByChildId);
  let maxRelative = 0;

  for (const descendantId of descendants) {
    const descendantDepth = computeDepth(descendantId, parentByChildId);
    maxRelative = Math.max(maxRelative, descendantDepth - rootDepth);
  }

  return maxRelative;
}

export function wouldExceedMaxDepth(params: {
  clusterId?: number;
  reportingToClusterId: number | null;
  parentByChildId: Map<number, number | null>;
}): boolean {
  const { clusterId, reportingToClusterId, parentByChildId } = params;

  if (reportingToClusterId == null) {
    if (clusterId == null) {
      return false;
    }
    return (
      1 + computeSubtreeHeight(clusterId, parentByChildId) >
      MAX_CLUSTER_HIERARCHY_DEPTH
    );
  }

  const parentDepth = computeDepth(reportingToClusterId, parentByChildId);
  const newDepth = parentDepth + 1;

  if (clusterId == null) {
    return newDepth > MAX_CLUSTER_HIERARCHY_DEPTH;
  }

  const subtreeHeight = computeSubtreeHeight(clusterId, parentByChildId);
  return newDepth + subtreeHeight > MAX_CLUSTER_HIERARCHY_DEPTH;
}

export function evaluateReportingToSelection(params: {
  clusterId?: number;
  reportingToClusterId: number | null;
  parentByChildId: Map<number, number | null>;
  parentExists: boolean;
}): TReportingToValidationResult {
  const { clusterId, reportingToClusterId, parentByChildId, parentExists } =
    params;

  if (reportingToClusterId == null) {
    return { isValid: true };
  }

  if (clusterId != null && reportingToClusterId === clusterId) {
    return {
      isValid: false,
      errorCode:
        CLUSTER_ERROR_VOCABULARY.REPORTING_TO_CIRCULAR_DEPENDENCY.error_code,
      message:
        CLUSTER_ERROR_VOCABULARY.REPORTING_TO_CIRCULAR_DEPENDENCY.message,
    };
  }

  if (!parentExists) {
    return {
      isValid: false,
      errorCode:
        CLUSTER_ERROR_VOCABULARY.REPORTING_TO_CLUSTER_NOT_FOUND.error_code,
      message: CLUSTER_ERROR_VOCABULARY.REPORTING_TO_CLUSTER_NOT_FOUND.message,
    };
  }

  if (clusterId != null) {
    const descendants = collectDescendantClusterIds(clusterId, parentByChildId);
    if (descendants.has(reportingToClusterId)) {
      return {
        isValid: false,
        errorCode:
          CLUSTER_ERROR_VOCABULARY.REPORTING_TO_CIRCULAR_DEPENDENCY.error_code,
        message:
          CLUSTER_ERROR_VOCABULARY.REPORTING_TO_CIRCULAR_DEPENDENCY.message,
      };
    }
  }

  if (
    wouldExceedMaxDepth({
      clusterId,
      reportingToClusterId,
      parentByChildId,
    })
  ) {
    return {
      isValid: false,
      errorCode:
        CLUSTER_ERROR_VOCABULARY.REPORTING_TO_EXCEEDS_MAX_DEPTH.error_code,
      message: CLUSTER_ERROR_VOCABULARY.REPORTING_TO_EXCEEDS_MAX_DEPTH.message,
    };
  }

  return { isValid: true };
}

export function resolveReportingToClusterId(params: {
  reportsToAnotherCluster?: boolean;
  reportingToClusterId?: number | null;
}): number | null {
  const { reportsToAnotherCluster, reportingToClusterId } = params;

  if (reportsToAnotherCluster === false) {
    return null;
  }

  if (reportsToAnotherCluster === true) {
    return reportingToClusterId ?? null;
  }

  return reportingToClusterId ?? null;
}
