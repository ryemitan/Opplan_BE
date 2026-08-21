import { CaslAbilityFactory } from './caslAbilityFactory';
import { ObjectivePermissionEntity } from '../permissions/entities';
import { EPermissionAction } from '../enums/permission-action.enum';
import { ERole } from '../../modules/user-role/enums/role.enum';
import { EUserAssignment } from '../../modules/user/enums/user-assignment.enum';
import { EObjectiveRung } from '../enums/objective-rung.enum';

/**
 * AOP-1234 Phase 4 — the objective CREATE/UPDATE/DELETE CASL rules were
 * genericized from hardcoded objective tier ids (TIER_2=6, TIER_2_5=7) to the
 * org-level rung tier-id sets from P3's `ObjectiveTierResolver`.
 *
 * The invariant under test is: with the legacy scope ({6}/{7}) behaviour is
 * byte-for-byte unchanged, and a new tier's id appearing in a rung set makes
 * that tier inherit the identical role scope.
 */
interface TierScope {
  divisionRungTierIds: number[];
  reportingRungTierIds: number[];
}

const LEGACY_SCOPE: TierScope = {
  divisionRungTierIds: [6],
  reportingRungTierIds: [7],
};

/** The `listObjectiveTiers()` shape the factory derives its rung sets from. */
const toTierInfos = (scope: TierScope) => [
  ...scope.divisionRungTierIds.map((tierId) => ({
    tierId,
    rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
    isRetired: false,
  })),
  ...scope.reportingRungTierIds.map((tierId) => ({
    tierId,
    rung: EObjectiveRung.REPORTING_DEPARTMENT,
    isRetired: false,
  })),
];

const makeFactory = (
  scope: TierScope = LEGACY_SCOPE,
  departmentIdsUnderDivision: number[] = [],
) => {
  const departmentService = {
    getDepartmentIdsByDivisionIdsArr: jest
      .fn()
      .mockResolvedValue(departmentIdsUnderDivision),
  };
  const objectiveToDepartment = { findAll: jest.fn().mockResolvedValue([]) };
  const objectiveToDivision = { findAll: jest.fn().mockResolvedValue([]) };
  const objectiveTierResolver = {
    listObjectiveTiers: jest.fn().mockResolvedValue(toTierInfos(scope)),
  };

  const factory = new CaslAbilityFactory(
    departmentService as any,
    objectiveToDepartment as any,
    objectiveToDivision as any,
    objectiveTierResolver as any,
  );

  return { factory, departmentService, objectiveTierResolver };
};

const divisionAdmin = (divisionId: number) =>
  ({
    roles: [
      {
        role: ERole.DIVISION_ADMINISTRATOR,
        roleAssignments: [
          { entityId: divisionId, entityType: EUserAssignment.DIVISION },
        ],
      },
    ],
  }) as any;

const headOfDepartment = (departmentId: number) =>
  ({
    roles: [
      {
        role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        roleAssignments: [
          { entityId: departmentId, entityType: EUserAssignment.DEPARTMENT },
        ],
      },
    ],
  }) as any;

const subject = (attrs: Record<string, unknown>) =>
  new ObjectivePermissionEntity(attrs);

describe('CaslAbilityFactory — objective tier permission scoping (AOP-1234 P4)', () => {
  describe('preserves legacy tier objective permission scoping', () => {
    it('scopes a division admin to Tier-2 objectives of their division and Tier-2.5 of child departments', async () => {
      const { factory } = makeFactory(LEGACY_SCOPE, [50]);
      const ability = await factory.defineAbility(
        divisionAdmin(10),
        ObjectivePermissionEntity,
        EPermissionAction.CREATE,
      );

      // Tier-2 (id 6) for the admin's own division — allowed (unchanged).
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 6, divisionIds: [10] }),
        ),
      ).toBe(true);
      // Tier-2 for a foreign division — denied.
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 6, divisionIds: [99] }),
        ),
      ).toBe(false);
      // Tier-2.5 (id 7) for a department under the division — allowed.
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 7, departmentIds: [50] }),
        ),
      ).toBe(true);
      // Tier-2.5 for a department NOT under the division — denied.
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 7, departmentIds: [51] }),
        ),
      ).toBe(false);
    });

    it('scopes a head of department to Tier-2 and Tier-2.5 objectives of their department only', async () => {
      const { factory } = makeFactory(LEGACY_SCOPE);
      const ability = await factory.defineAbility(
        headOfDepartment(5),
        ObjectivePermissionEntity,
        EPermissionAction.CREATE,
      );

      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 6, departmentIds: [5] }),
        ),
      ).toBe(true);
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 7, departmentIds: [5] }),
        ),
      ).toBe(true);
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 6, departmentIds: [99] }),
        ),
      ).toBe(false);
    });

    it('does not grant a new tier id under the legacy scope (proves the set actually gates)', async () => {
      const { factory } = makeFactory(LEGACY_SCOPE, [50]);
      const ability = await factory.defineAbility(
        divisionAdmin(10),
        ObjectivePermissionEntity,
        EPermissionAction.CREATE,
      );

      // id 30 is not in divisionRungTierIds ({6}) → must be denied.
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 30, divisionIds: [10] }),
        ),
      ).toBe(false);
    });
  });

  describe('scopes objective read/create by org-level tier set', () => {
    it('lets a division admin create objectives for a NEW Division-rung tier under the Tier-2 rule', async () => {
      // A new Division tier materialized objective assessment-level id 30.
      const scope: TierScope = {
        divisionRungTierIds: [6, 30],
        reportingRungTierIds: [7],
      };
      const { factory } = makeFactory(scope, [50]);
      const ability = await factory.defineAbility(
        divisionAdmin(10),
        ObjectivePermissionEntity,
        EPermissionAction.CREATE,
      );

      // The new tier inherits the exact Tier-2 division scope…
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 30, divisionIds: [10] }),
        ),
      ).toBe(true);
      // …and the same foreign-division denial.
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 30, divisionIds: [99] }),
        ),
      ).toBe(false);
      // Legacy id still works.
      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 6, divisionIds: [10] }),
        ),
      ).toBe(true);
    });

    it('lets a head of department create objectives for a new same-rung tier', async () => {
      const scope: TierScope = {
        divisionRungTierIds: [6, 30],
        reportingRungTierIds: [7],
      };
      const { factory } = makeFactory(scope);
      const ability = await factory.defineAbility(
        headOfDepartment(5),
        ObjectivePermissionEntity,
        EPermissionAction.CREATE,
      );

      expect(
        ability.can(
          EPermissionAction.CREATE,
          subject({ tierId: 30, departmentIds: [5] }),
        ),
      ).toBe(true);
    });
  });
});
