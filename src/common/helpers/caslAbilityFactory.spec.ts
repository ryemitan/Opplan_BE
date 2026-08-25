import { Op } from 'sequelize';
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

/**
 * A junction-table mock that honours the queried ids, so a grant scoped by
 * `objectiveIds` is genuinely exercised: a mock returning one fixed list would
 * pass for any scoping, correct or not.
 */
const junctionMock = (
  fkColumn: 'departmentId' | 'divisionId',
  objectivesByOwnerId: Record<number, number[]>,
) => ({
  findAll: jest.fn(async ({ where }: any) => {
    // `Op.in` is a Symbol, so it is invisible to Object.keys — read it directly.
    const requested: number[] = where?.[fkColumn]?.[Op.in] ?? [];
    return requested.flatMap((ownerId) =>
      (objectivesByOwnerId[ownerId] ?? []).map((objectiveId) => ({
        objectiveId,
      })),
    );
  }),
});

const makeFactory = (
  scope: TierScope = LEGACY_SCOPE,
  departmentIdsUnderDivision: number[] = [],
  objectivesByDepartmentId: Record<number, number[]> = {},
  objectivesByDivisionId: Record<number, number[]> = {},
) => {
  const departmentService = {
    getDepartmentIdsByDivisionIdsArr: jest
      .fn()
      .mockResolvedValue(departmentIdsUnderDivision),
  };
  const objectiveToDepartment = junctionMock(
    'departmentId',
    objectivesByDepartmentId,
  );
  const objectiveToDivision = junctionMock(
    'divisionId',
    objectivesByDivisionId,
  );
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

  /**
   * AOP-1234 follow-up bug — HoD and MD got 403 retiring objectives of their own
   * department/division. Retire/reactivate reused `UPDATE`, whose CASL subject
   * carries the target `tierId` read from the request BODY; both routes are
   * bodyless, so every grant with a `tierId` condition could never match and only
   * Platform Admin (whose grant is unconditional) got through.
   *
   * These actions are therefore scoped by objective id alone, like DELETE. The
   * tests below assert the scoping is real, not just permissive.
   */
  describe('objective retire/reactivate scoping (bodyless actions)', () => {
    const RETIREMENT_ACTIONS = [
      EPermissionAction.RETIRE_OBJECTIVE,
      EPermissionAction.REACTIVATE_OBJECTIVE,
    ];

    const managingDirector = (divisionId: number) =>
      ({
        roles: [
          {
            role: ERole.MANAGING_DIRECTOR,
            roleAssignments: [
              { entityId: divisionId, entityType: EUserAssignment.DIVISION },
            ],
          },
        ],
      }) as any;

    const platformAdmin = () =>
      ({
        roles: [{ role: ERole.PLATFORM_ADMINISTRATOR, roleAssignments: [] }],
      }) as any;

    it.each(RETIREMENT_ACTIONS)(
      'grants %s to a managing director for their division',
      async (action) => {
        // Division 10 owns objective 100; department 50 (under it) owns 200.
        const { factory } = makeFactory(
          LEGACY_SCOPE,
          [50],
          { 50: [200] },
          { 10: [100] },
        );
        const ability = await factory.defineAbility(
          managingDirector(10),
          ObjectivePermissionEntity,
          action,
        );

        expect(ability.can(action, subject({ objectiveIds: 100 }))).toBe(true);
        // Reporting-rung objectives of child departments are in reach too.
        expect(ability.can(action, subject({ objectiveIds: 200 }))).toBe(true);
        // An objective of some other division is not.
        expect(ability.can(action, subject({ objectiveIds: 999 }))).toBe(false);
      },
    );

    it.each(RETIREMENT_ACTIONS)(
      'grants %s to a head of department for their own department',
      async (action) => {
        const { factory } = makeFactory(LEGACY_SCOPE, [], { 5: [300] });
        const ability = await factory.defineAbility(
          headOfDepartment(5),
          ObjectivePermissionEntity,
          action,
        );

        expect(ability.can(action, subject({ objectiveIds: 300 }))).toBe(true);
        expect(ability.can(action, subject({ objectiveIds: 999 }))).toBe(false);
      },
    );

    it.each(RETIREMENT_ACTIONS)(
      'grants %s unconditionally to a platform administrator',
      async (action) => {
        const { factory } = makeFactory();
        const ability = await factory.defineAbility(
          platformAdmin(),
          ObjectivePermissionEntity,
          action,
        );

        expect(ability.can(action, subject({ objectiveIds: 12345 }))).toBe(
          true,
        );
      },
    );

    it.each(RETIREMENT_ACTIONS)(
      'carries no tierId condition for %s, so a subject without one still matches',
      async (action) => {
        // The regression that caused the bug: the guard cannot supply a tierId
        // for a bodyless route, so a grant conditioned on one denies everything.
        const { factory } = makeFactory(LEGACY_SCOPE, [], { 5: [300] });
        const ability = await factory.defineAbility(
          headOfDepartment(5),
          ObjectivePermissionEntity,
          action,
        );

        expect(
          ability.can(
            action,
            subject({ objectiveIds: 300, tierId: undefined }),
          ),
        ).toBe(true);
      },
    );

    it.each(RETIREMENT_ACTIONS)(
      'denies %s to a role with no assignment on the objective',
      async (action) => {
        const { factory } = makeFactory(LEGACY_SCOPE, [], { 5: [300] });
        const ability = await factory.defineAbility(
          headOfDepartment(77),
          ObjectivePermissionEntity,
          action,
        );

        expect(ability.can(action, subject({ objectiveIds: 300 }))).toBe(false);
      },
    );
  });

  /**
   * The reporting-rung UPDATE gap, found while tracing the retire 403.
   *
   * `CREATE` has covered both the division and reporting rungs for HoD /
   * Department Administrator since AOP-1234 P4, but `UPDATE` only ever granted
   * the division rung — so a Head of Department could create a Tier 2.5
   * objective and then get a 403 editing it. MD / Division Administrator always
   * had both.
   */
  describe('objective UPDATE rung coverage', () => {
    it('lets a head of department update BOTH rungs of their own department', async () => {
      const { factory } = makeFactory(LEGACY_SCOPE, [], { 5: [300] });
      const ability = await factory.defineAbility(
        headOfDepartment(5),
        ObjectivePermissionEntity,
        EPermissionAction.UPDATE,
      );

      // Division rung (Tier 2) — worked before.
      expect(
        ability.can(
          EPermissionAction.UPDATE,
          subject({ tierId: 6, objectiveIds: 300 }),
        ),
      ).toBe(true);
      // Reporting rung (Tier 2.5) — this is the grant that was missing.
      expect(
        ability.can(
          EPermissionAction.UPDATE,
          subject({ tierId: 7, objectiveIds: 300 }),
        ),
      ).toBe(true);
    });

    it('still scopes a head of department to their own department objectives', async () => {
      // The org scope must be untouched by adding the rung: a foreign
      // objective stays denied on both rungs.
      const { factory } = makeFactory(LEGACY_SCOPE, [], { 5: [300] });
      const ability = await factory.defineAbility(
        headOfDepartment(5),
        ObjectivePermissionEntity,
        EPermissionAction.UPDATE,
      );

      expect(
        ability.can(
          EPermissionAction.UPDATE,
          subject({ tierId: 7, objectiveIds: 999 }),
        ),
      ).toBe(false);
      expect(
        ability.can(
          EPermissionAction.UPDATE,
          subject({ tierId: 6, objectiveIds: 999 }),
        ),
      ).toBe(false);
    });

    it('does not let a head of department update a cluster-rung objective', async () => {
      // Neither rung set contains the cluster tier (id 5), so moving an
      // objective onto it stays denied — the grant added must not widen this.
      const { factory } = makeFactory(LEGACY_SCOPE, [], { 5: [300] });
      const ability = await factory.defineAbility(
        headOfDepartment(5),
        ObjectivePermissionEntity,
        EPermissionAction.UPDATE,
      );

      expect(
        ability.can(
          EPermissionAction.UPDATE,
          subject({ tierId: 5, objectiveIds: 300 }),
        ),
      ).toBe(false);
    });

    it('lets a head of department update a NEW reporting-rung tier', async () => {
      // Keyed on the rung set, not literal id 7, so an admin-created tier at the
      // reporting rung inherits the same scope.
      const scope: TierScope = {
        divisionRungTierIds: [6],
        reportingRungTierIds: [7, 31],
      };
      const { factory } = makeFactory(scope, [], { 5: [300] });
      const ability = await factory.defineAbility(
        headOfDepartment(5),
        ObjectivePermissionEntity,
        EPermissionAction.UPDATE,
      );

      expect(
        ability.can(
          EPermissionAction.UPDATE,
          subject({ tierId: 31, objectiveIds: 300 }),
        ),
      ).toBe(true);
    });
  });
});
