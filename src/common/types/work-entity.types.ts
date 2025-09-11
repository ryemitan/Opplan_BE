const WORK_ENTITY_TYPE_NAMES = [
  'INITIATIVE',
  'PROGRAMME',
  'PROJECT',
  'KEY-ACTIVITY',
] as const;
export type TWorkEntityTypeName = (typeof WORK_ENTITY_TYPE_NAMES)[number];

export type TWithParentId<T> = T & { parentId: number | null };
export type TWithDepth<T> = T & { depth: number | null };
