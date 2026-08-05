import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';

/**
 * The values a template title token resolves against when an OP Plan is
 * materialized from a template. `year` is the selected planning year;
 * `fullName`/`shortName` come from the OP's organizational entity;
 * `entityTypeLabel` is the display label for the `ENTITY_TYPE` token —
 * precomputed by the caller so a management-unit department can render as
 * "Unit" (which the coarse `EOperationPlanEntityType` enum cannot express),
 * mirroring the legacy title logic in `OperationPlanService`.
 */
export interface TitleResolutionContext {
  year: number;
  fullName: string;
  shortName: string;
  entityTypeLabel: string;
  /**
   * The comma-joined short names of the organizational entities assigned to the
   * Work Programmes pillar currently being materialized (AOP-6181). Set
   * per-pillar by the caller; the `ASSIGNED_ENTITY_SHORT_NAMES` token resolves
   * to it. Undefined/absent for every other title format → the token renders ''.
   */
  assignedEntityShortNames?: string;
}

const resolveToken = (
  token: ETemplateTitleToken,
  ctx: TitleResolutionContext,
): string => {
  switch (token) {
    case ETemplateTitleToken.CURRENT_YEAR:
      return String(ctx.year);
    case ETemplateTitleToken.FUTURE_YEAR:
      return String(ctx.year + 1);
    case ETemplateTitleToken.ORG_FULL_NAME:
      return ctx.fullName;
    case ETemplateTitleToken.ORG_SHORT_NAME:
      return ctx.shortName;
    case ETemplateTitleToken.ENTITY_TYPE:
      return ctx.entityTypeLabel;
    case ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES:
      return ctx.assignedEntityShortNames ?? '';
    default:
      return '';
  }
};

/**
 * Resolves a template {@link TitleFormat} (ordered text + token segments) into a
 * plain string. Text segments pass through verbatim (they carry their own
 * spacing); token segments resolve against {@link TitleResolutionContext}.
 * Applied to the plan title (`opPlanTitleFormat`), each section `titleFormat`
 * and a Subsection element's `predefinedText`. Returns `''` for an empty or
 * absent format.
 */
export const resolveTitleFormat = (
  format: TitleFormat | null | undefined,
  ctx: TitleResolutionContext,
): string => {
  if (!format || format.length === 0) {
    return '';
  }

  return format
    .map((segment) =>
      segment.kind === 'text'
        ? segment.value
        : resolveToken(segment.token, ctx),
    )
    .join('');
};
