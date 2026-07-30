import { ERole } from '@modules/user-role/enums/role.enum';

/**
 * AOP-4875 (Q3) — automatic, bidirectional role conversion between a
 * Department and its successor Division.
 *
 * Upgrade (Department -> Division):
 *   Head of Department / Management Unit -> Managing Director
 *   Personal Assistant                   -> Personal Assistant
 *   Office Manager                        -> Office Manager
 *   Department Administrator              -> Division Administrator
 *   Standard User / Platform Admin / CRR Admin -> unchanged (carried over as-is;
 *     these are not entity-personnel roles, so they keep their role on the new
 *     division rather than blocking the conversion)
 *
 * Any role assignment on the source entity that is NOT a key of this map
 * aborts the conversion rather than being guessed — see
 * `EntityConversionService.convertDepartmentToDivision`. The reverse map for
 * the downgrade direction lands with P5.
 */
export const UPGRADE_ROLE_MAP: Partial<Record<ERole, ERole>> = {
  [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT]: ERole.MANAGING_DIRECTOR,
  [ERole.PERSONAL_ASSISTANT]: ERole.PERSONAL_ASSISTANT,
  [ERole.OFFICE_MANAGER]: ERole.OFFICE_MANAGER,
  [ERole.DEPARTMENT_ADMINISTRATOR]: ERole.DIVISION_ADMINISTRATOR,
  [ERole.STANDARD_USER]: ERole.STANDARD_USER,
  [ERole.PLATFORM_ADMINISTRATOR]: ERole.PLATFORM_ADMINISTRATOR,
  [ERole.CRR_ADMINISTRATOR]: ERole.CRR_ADMINISTRATOR,
};
