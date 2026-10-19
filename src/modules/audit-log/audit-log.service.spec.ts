import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogService } from './audit-log.service';
import { AuditLogExportTransformer } from './presenters/audit-log-export.transformer';
import { AUDIT_LOG_ERROR_VOCABULARY } from '../../common/error-vocabularies/audit-log.error.vocabulary';
import { getIsoDate30DaysAgo } from '../../common/helpers/date';
import { AppLogger } from '../app-logger/app-logger.service';
import { AppConfigService } from '../app-config/app-config.service';
import { UserService } from '../user/user.service';
import { DepartmentService } from '../department/department.service';
import { EAuditAction } from './enums/audit-action.enum';
import { EAuditEntity } from './enums/audit-entity.enum';
import { ERole } from '../user-role/enums/role.enum';
import { EUserAssignment } from '../user/enums/user-assignment.enum';
import { User } from '../../common/database/models/user.model';
import { ELogType } from '../../common/enums/log-type.enum';
import { MAX_AUDIT_LOG_PDF_ROWS } from './audit-log-export.constants';

describe('AuditLogService', () => {
  let service: AuditLogService;
  let logger: { log: jest.Mock; warn: jest.Mock; error: jest.Mock };
  let userService: {
    findAllByIds: jest.Mock;
    getUserWithNestedAssignments: jest.Mock;
  };
  let departmentService: { getDepartmentIdsByDivisionIdsArr: jest.Mock };
  let config: {
    seqApiKey: string;
    seqApiUrl: string;
    seqServiceName: string;
    appEnv: string;
  };

  const fetchMock = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(async () => {
    logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    userService = {
      findAllByIds: jest.fn().mockResolvedValue([]),
      getUserWithNestedAssignments: jest.fn().mockResolvedValue([]),
    };
    departmentService = {
      getDepartmentIdsByDivisionIdsArr: jest.fn().mockResolvedValue([]),
    };
    config = {
      seqApiKey: 'test-api-key',
      seqApiUrl: 'http://seq.local',
      seqServiceName: 'operation-plan-be',
      appEnv: 'testing',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditLogService,
        { provide: AppLogger, useValue: logger },
        { provide: AppConfigService, useValue: config },
        { provide: UserService, useValue: userService },
        { provide: DepartmentService, useValue: departmentService },
        AuditLogExportTransformer,
      ],
    }).compile();

    service = module.get<AuditLogService>(AuditLogService);

    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  const actor = {
    id: 42,
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@example.com',
  };

  describe('logCreate / logUpdate / logDelete / logAction', () => {
    it('emits a CREATE event with the actor and entity payload', () => {
      service.logCreate({
        entityType: EAuditEntity.OBJECTIVE,
        entityId: 7,
        entityName: 'Increase Trade',
        actor,
        metadata: { divisionId: 1 },
        snapshot: { name: 'Increase Trade' },
      });

      expect(logger.log).toHaveBeenCalledTimes(1);
      const [message, payload] = logger.log.mock.calls[0];
      expect(message).toMatch(/Audit:/);
      expect(payload).toMatchObject({
        auditLogType: ELogType.AUDIT_LOG,
        actionType: EAuditAction.CREATE,
        entityType: EAuditEntity.OBJECTIVE,
        entityId: 7,
        entityName: 'Increase Trade',
        actorId: 42,
        actorFullName: 'Jane Doe',
        actorEmail: 'jane@example.com',
        metadata: { divisionId: 1 },
        snapshot: { name: 'Increase Trade' },
      });
      expect(payload.timestamp).toBeDefined();
      expect(payload.summarySearchTerms).toEqual(['Increase Trade']);
      expect(payload.summarySearchText).toBe('Increase Trade');
    });

    it('emits an UPDATE event including the changes diff', () => {
      service.logUpdate({
        entityType: EAuditEntity.JOB_TITLE,
        entityId: 1,
        entityName: 'Engineer II',
        actor,
        changes: [
          { field: 'fullName', oldValue: 'Engineer', newValue: 'Engineer II' },
        ],
      });

      expect(logger.log).toHaveBeenCalledTimes(1);
      const [, payload] = logger.log.mock.calls[0];
      expect(payload.actionType).toBe(EAuditAction.UPDATE);
      expect(payload.changes).toEqual([
        { field: 'fullName', oldValue: 'Engineer', newValue: 'Engineer II' },
      ]);
      expect(payload.summarySearchTerms).toEqual(
        expect.arrayContaining(['Engineer II', 'Engineer']),
      );
      expect(payload.summarySearchText).toBe('Engineer II Engineer');
    });

    it('merges extra props on UPDATE events', () => {
      service.logUpdate({
        entityType: EAuditEntity.OP_PLAN,
        entityId: 'op-1',
        entityName: 'FY26 Plan',
        actor,
        changes: [],
        extra: { updatedSections: 'Section 1, Section 4' },
      });

      const [, payload] = logger.log.mock.calls[0];
      expect(payload.actionType).toBe(EAuditAction.UPDATE);
      expect(payload.updatedSections).toBe('Section 1, Section 4');
    });

    it('emits actorRoleDisplay when actorRoles are present', () => {
      service.logCreate({
        entityType: EAuditEntity.USER,
        entityId: 1,
        entityName: 'Jane Doe',
        actor,
        actorRoles: ['platform_administrator'],
      });

      const [, payload] = logger.log.mock.calls[0];
      expect(payload.actorRoleDisplay).toBe('Platform Administrator');
    });

    it('emits a DELETE event', () => {
      service.logDelete({
        entityType: EAuditEntity.DIVISION,
        entityId: 9,
        entityName: 'Operations',
        actor,
      });

      const [, payload] = logger.log.mock.calls[0];
      expect(payload.actionType).toBe(EAuditAction.DELETE);
      expect(payload.entityType).toBe(EAuditEntity.DIVISION);
    });

    it('emits a generic action with extra props merged at top level', () => {
      service.logAction({
        entityType: EAuditEntity.OP_PLAN,
        entityId: 100,
        entityName: 'OP Plan FY26',
        actor,
        actionType: EAuditAction.SEND_FOR_REVIEW,
        extra: {
          previousStatus: 'draft',
          newStatus: 'submitted_for_review',
        },
      });

      const [, payload] = logger.log.mock.calls[0];
      expect(payload.actionType).toBe(EAuditAction.SEND_FOR_REVIEW);
      expect(payload.previousStatus).toBe('draft');
      expect(payload.newStatus).toBe('submitted_for_review');
    });
  });

  describe('diffChanges', () => {
    it('returns only fields that actually changed', () => {
      const changes = service.diffChanges(
        { name: 'A', tierId: 1, divisionId: 5 },
        { name: 'B', tierId: 1, divisionId: 5 },
        ['name', 'tierId', 'divisionId'],
      );

      expect(changes).toEqual([
        { field: 'name', oldValue: 'A', newValue: 'B' },
      ]);
    });

    it('returns an empty array when before is missing', () => {
      const changes = service.diffChanges(null, { name: 'B' }, [
        'name',
      ] as Array<'name'>);
      expect(changes).toEqual([]);
    });

    it('coerces undefined values to null in the diff', () => {
      const changes = service.diffChanges(
        { name: 'A', extra: undefined as unknown as string },
        { name: 'B', extra: 'something' },
        ['name', 'extra'],
      );

      const extraChange = changes.find((c) => c.field === 'extra');
      expect(extraChange).toEqual({
        field: 'extra',
        oldValue: null,
        newValue: 'something',
      });
    });

    it('skips fields where both values are undefined', () => {
      const changes = service.diffChanges(
        { name: 'A' } as Record<string, unknown>,
        { name: 'A' } as Record<string, unknown>,
        ['missing'],
      );
      expect(changes).toEqual([]);
    });
  });

  describe('buildScope', () => {
    function buildUser(
      roles: Array<{
        role: ERole;
        roleAssignments?: Array<{
          entityType: EUserAssignment;
          entityId: number;
        }>;
      }>,
    ): User {
      return {
        id: 1,
        firstName: 'Test',
        lastName: 'User',
        email: 't@example.com',
        roles: roles.map((r) => ({
          role: r.role,
          roleAssignments: r.roleAssignments ?? [],
        })),
      } as unknown as User;
    }

    it('flags Platform Administrators as full access', async () => {
      const scope = await service.buildScope(
        buildUser([{ role: ERole.PLATFORM_ADMINISTRATOR }]),
      );

      expect(scope.hasFullAccess).toBe(true);
      expect(scope.isCrrAdmin).toBe(false);
      expect(scope.isOnlyCrrAdmin).toBe(false);
    });

    it('detects CRR-only Administrators', async () => {
      const scope = await service.buildScope(
        buildUser([{ role: ERole.CRR_ADMINISTRATOR }]),
      );

      expect(scope.hasFullAccess).toBe(false);
      expect(scope.isCrrAdmin).toBe(true);
      expect(scope.isOnlyCrrAdmin).toBe(true);
    });

    it('collects division ids for Division Administrators and resolves children', async () => {
      departmentService.getDepartmentIdsByDivisionIdsArr.mockResolvedValue([
        11, 12,
      ]);

      const scope = await service.buildScope(
        buildUser([
          {
            role: ERole.DIVISION_ADMINISTRATOR,
            roleAssignments: [
              { entityType: EUserAssignment.DIVISION, entityId: 3 },
              { entityType: EUserAssignment.DIVISION, entityId: 4 },
            ],
          },
        ]),
      );

      expect(scope.isDivisionAdmin).toBe(true);
      expect(scope.divisionIds.sort()).toEqual([3, 4]);
      expect(scope.childDepartmentIds.sort()).toEqual([11, 12]);
      expect(
        departmentService.getDepartmentIdsByDivisionIdsArr,
      ).toHaveBeenCalledWith([3, 4]);
    });

    it('collects department/subsidiary ids for matching admin roles', async () => {
      const scope = await service.buildScope(
        buildUser([
          {
            role: ERole.DEPARTMENT_ADMINISTRATOR,
            roleAssignments: [
              { entityType: EUserAssignment.DEPARTMENT, entityId: 21 },
            ],
          },
          {
            role: ERole.SUBSIDIARY_ADMINISTRATOR,
            roleAssignments: [
              { entityType: EUserAssignment.SUBSIDIARY, entityId: 31 },
            ],
          },
        ]),
      );

      expect(scope.isDepartmentAdmin).toBe(true);
      expect(scope.isSubsidiaryAdmin).toBe(true);
      expect(scope.departmentIds).toEqual([21]);
      expect(scope.subsidiaryIds).toEqual([31]);
    });
  });

  describe('buildSeqQuery', () => {
    const baseScope = {
      hasFullAccess: false,
      isCrrAdmin: false,
      isOnlyCrrAdmin: false,
      isDivisionAdmin: false,
      isDepartmentAdmin: false,
      isSubsidiaryAdmin: false,
      divisionIds: [],
      departmentIds: [],
      subsidiaryIds: [],
      childDepartmentIds: [],
    };

    it('always asserts the auditLogType filter', () => {
      const query = service.buildSeqQuery({
        ...baseScope,
        hasFullAccess: true,
      });
      expect(query).toContain(`auditLogType = '${ELogType.AUDIT_LOG}'`);
    });

    it('always pins the query to this service and environment', () => {
      const query = service.buildSeqQuery({
        ...baseScope,
        hasFullAccess: true,
      });
      expect(query).toContain("serviceName = 'operation-plan-be'");
      expect(query).toContain("env = 'testing'");
    });

    it('escapes quotes in the configured service name', () => {
      config.seqServiceName = "op'plan";
      const query = service.buildSeqQuery({
        ...baseScope,
        hasFullAccess: true,
      });
      expect(query).toContain("serviceName = 'op''plan'");
    });

    it('excludes CRR events for a non-CRR Platform Administrator', () => {
      const query = service.buildSeqQuery({
        ...baseScope,
        hasFullAccess: true,
      });
      expect(query).toContain(
        `@Properties.entityType <> '${EAuditEntity.CRR}'`,
      );
    });

    it('restricts CRR-only Administrators to CRR events', () => {
      const query = service.buildSeqQuery({
        ...baseScope,
        isCrrAdmin: true,
        isOnlyCrrAdmin: true,
      });
      expect(query).toBe(
        `auditLogType = '${ELogType.AUDIT_LOG}' AND serviceName = 'operation-plan-be' AND env = 'testing' AND @Properties.entityType = '${EAuditEntity.CRR}'`,
      );
    });

    it('AND-combines scope with text search', () => {
      const query = service.buildSeqQuery(
        { ...baseScope, hasFullAccess: true },
        { search: 'jane' },
      );
      expect(query).toContain(`auditLogType = '${ELogType.AUDIT_LOG}'`);
      expect(query).toContain("Contains(@Properties.actorFullName, 'jane') ci");
    });

    it('AND-combines scope with date range', () => {
      const query = service.buildSeqQuery(
        { ...baseScope, hasFullAccess: true },
        { dateFrom: '2026-05-01', dateTo: '2026-05-15' },
      );
      expect(query).toContain(
        "@Timestamp >= DateTime('2026-05-01T00:00:00.000Z')",
      );
      expect(query).toContain(
        "@Timestamp <= DateTime('2026-05-15T23:59:59.999Z')",
      );
    });

    it('escapes quotes in search term', () => {
      const query = service.buildSeqQuery(
        { ...baseScope, hasFullAccess: true },
        { search: "O'Brien" },
      );
      expect(query).toContain("O''Brien");
    });

    it('AND-combines scope with action type and affected area filters', () => {
      const query = service.buildSeqQuery(
        { ...baseScope, hasFullAccess: true },
        {
          actionTypes: [EAuditAction.CREATE],
          affectedAreas: [EAuditEntity.OBJECTIVE],
        },
      );
      expect(query).toContain("@Properties.actionType = 'create'");
      expect(query).toContain("@Properties.entityType = 'objective'");
    });

    it('emits OR clauses for Division Admin scope', () => {
      const query = service.buildSeqQuery({
        ...baseScope,
        isDivisionAdmin: true,
        divisionIds: [3],
        childDepartmentIds: [11],
      });

      expect(query).toContain('@Properties.metadata.divisionId = 3');
      expect(query).toContain('@Properties.metadata.departmentId = 11');
      expect(query).toMatch(/\(.* OR .*\)/);
    });

    it('scopes relatedDivisionId for division admin', () => {
      const query = service.buildSeqQuery({
        ...baseScope,
        isDivisionAdmin: true,
        divisionIds: [3],
        childDepartmentIds: [11],
      });

      // AOP-6760 — former-parent division visibility for the upgrade log.
      expect(query).toContain('@Properties.metadata.relatedDivisionId = 3');
    });
  });

  describe('canUserAccessLog', () => {
    const baseScope = {
      hasFullAccess: false,
      isCrrAdmin: false,
      isOnlyCrrAdmin: false,
      isDivisionAdmin: false,
      isDepartmentAdmin: false,
      isSubsidiaryAdmin: false,
      divisionIds: [] as number[],
      departmentIds: [] as number[],
      subsidiaryIds: [] as number[],
      childDepartmentIds: [] as number[],
    };

    it('allows Platform Admin (non CRR) to see non-CRR logs', () => {
      const access = service.canUserAccessLog(
        { ...baseScope, hasFullAccess: true },
        { entityType: EAuditEntity.DIVISION, metadata: {} },
      );
      expect(access).toBe(true);
    });

    it('denies non-CRR Platform Admin access to CRR logs', () => {
      const access = service.canUserAccessLog(
        { ...baseScope, hasFullAccess: true },
        { entityType: EAuditEntity.CRR, metadata: {} },
      );
      expect(access).toBe(false);
    });

    it('allows CRR-only Admin only on CRR logs', () => {
      const scope = { ...baseScope, isCrrAdmin: true, isOnlyCrrAdmin: true };
      expect(
        service.canUserAccessLog(scope, { entityType: EAuditEntity.CRR }),
      ).toBe(true);
      expect(
        service.canUserAccessLog(scope, { entityType: EAuditEntity.OP_PLAN }),
      ).toBe(false);
    });

    it('allows Division Admin to see logs from owned divisions and child departments', () => {
      const scope = {
        ...baseScope,
        isDivisionAdmin: true,
        divisionIds: [3],
        childDepartmentIds: [11],
      };
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.OBJECTIVE,
          metadata: { divisionId: 3 },
        }),
      ).toBe(true);
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.OBJECTIVE,
          metadata: { departmentId: 11 },
        }),
      ).toBe(true);
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.OBJECTIVE,
          metadata: { divisionId: 99 },
        }),
      ).toBe(false);
    });

    it('grants former-parent division admin on upgrade log', () => {
      const scope = {
        ...baseScope,
        isDivisionAdmin: true,
        divisionIds: [3],
        childDepartmentIds: [] as number[],
      };
      // Successor division is 8; the viewer administers division 3 — the department's
      // former parent ("reported to their division before the upgrade"). No departmentId
      // match is possible (childDepartmentIds empty), so the grant can only come from
      // relatedDivisionId — this isolates the Phase 2 code path.
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.DEPARTMENT,
          actionType: EAuditAction.UPGRADE_TO_DIVISION,
          metadata: { divisionId: 8, relatedDivisionId: 3 },
        }),
      ).toBe(true);
    });

    it('does not widen scope when relatedDivisionId absent or unrelated', () => {
      const scope = {
        ...baseScope,
        isDivisionAdmin: true,
        divisionIds: [3],
        childDepartmentIds: [] as number[],
      };
      // relatedDivisionId points at a different division → no match.
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.DEPARTMENT,
          actionType: EAuditAction.UPGRADE_TO_DIVISION,
          metadata: { divisionId: 8, relatedDivisionId: 9 },
        }),
      ).toBe(false);
      // No relatedDivisionId at all → existing behaviour unchanged.
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.DEPARTMENT,
          actionType: EAuditAction.UPGRADE_TO_DIVISION,
          metadata: { divisionId: 8 },
        }),
      ).toBe(false);
    });

    it('denies access when metadata is empty for a scoped admin', () => {
      const scope = {
        ...baseScope,
        isDepartmentAdmin: true,
        departmentIds: [5],
      };
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.OBJECTIVE,
        }),
      ).toBe(false);
    });

    it('allows Division Admin to see Complete Activity logs scoped by divisionId', () => {
      const scope = {
        ...baseScope,
        isDivisionAdmin: true,
        divisionIds: [3],
        childDepartmentIds: [11],
      };
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.PROGRESS_REPORTING,
          metadata: { divisionId: 3, opPlanId: 'op-1' },
        }),
      ).toBe(true);
    });

    it('allows Division Admin to see Complete Activity logs for child departments', () => {
      const scope = {
        ...baseScope,
        isDivisionAdmin: true,
        divisionIds: [3],
        childDepartmentIds: [11],
      };
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.PROGRESS_REPORTING,
          metadata: { departmentId: 11, divisionId: 3, opPlanId: 'op-2' },
        }),
      ).toBe(true);
    });

    it('allows Subsidiary Admin to see Complete Activity logs scoped by subsidiaryId', () => {
      const scope = {
        ...baseScope,
        isSubsidiaryAdmin: true,
        subsidiaryIds: [7],
      };
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.PROGRESS_REPORTING,
          metadata: { subsidiaryId: 7, opPlanId: 'op-3' },
        }),
      ).toBe(true);
    });

    it('allows Department Admin to see Complete Activity logs scoped by departmentId', () => {
      const scope = {
        ...baseScope,
        isDepartmentAdmin: true,
        departmentIds: [5],
      };
      expect(
        service.canUserAccessLog(scope, {
          entityType: EAuditEntity.PROGRESS_REPORTING,
          metadata: { departmentId: 5, divisionId: 3, opPlanId: 'op-4' },
        }),
      ).toBe(true);
    });
  });

  describe('convertPropertiesToObject', () => {
    it('flattens Seq Properties array into an object', () => {
      const props = service.convertPropertiesToObject([
        { Name: 'actorId', Value: 1 },
        { Name: 'actionType', Value: 'create' },
      ]);
      expect(props).toEqual({ actorId: 1, actionType: 'create' });
    });
  });

  describe('getAuditLogs', () => {
    const user = {
      id: 1,
      firstName: 'Test',
      lastName: 'User',
      email: 't@example.com',
      roles: [{ role: ERole.PLATFORM_ADMINISTRATOR, roleAssignments: [] }],
    } as unknown as User;

    it('returns rows and count on success', async () => {
      const fakeEvent = {
        Id: 'event-1',
        Timestamp: '2026-01-01T00:00:00Z',
        Properties: [
          { Name: 'actorId', Value: 42 },
          { Name: 'actorFullName', Value: 'Jane Doe' },
          { Name: 'actionType', Value: EAuditAction.CREATE },
          { Name: 'entityType', Value: EAuditEntity.OBJECTIVE },
          { Name: 'entityName', Value: 'Increase Trade' },
        ],
      };

      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Events: [fakeEvent] }),
          text: async () => '',
        })
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Rows: [[1]] }),
        });

      const result = await service.getAuditLogs({ page: 1, limit: 10 }, user);

      expect(result.count).toBe(1);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].id).toBe('event-1');
      expect(result.rows[0].actor.fullName).toBe('Jane Doe');
      expect(result.rows[0].actionType).toBe(EAuditAction.CREATE);
      expect(result.rows[0].affectedArea).toBe('objective');
      expect(result.rows[0].summary).toBe('Increase Trade');
    });

    it('returns lowercase cluster slug for affected area', async () => {
      const fakeEvent = {
        Id: 'event-cluster',
        Timestamp: '2026-01-01T00:00:00Z',
        Properties: [
          { Name: 'actorId', Value: 42 },
          { Name: 'actionType', Value: EAuditAction.CREATE },
          { Name: 'entityType', Value: EAuditEntity.CLUSTER },
          { Name: 'entityName', Value: 'Test Cluster' },
        ],
      };

      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Events: [fakeEvent] }),
          text: async () => '',
        })
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Rows: [[1]] }),
        });

      const result = await service.getAuditLogs({ page: 1, limit: 10 }, user);

      expect(result.rows[0].affectedArea).toBe('cluster');
    });

    it('passes search and date filters to Seq signal and count', async () => {
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Events: [] }),
          text: async () => '',
        })
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Rows: 0 }),
        });

      await service.getAuditLogs(
        {
          page: 1,
          limit: 10,
          search: 'trade',
          dateFrom: '2026-01-01',
          dateTo: '2026-12-31',
        },
        user,
      );

      const signalUrl = fetchMock.mock.calls[0][0] as string;
      expect(signalUrl).toContain('filter=');
      expect(decodeURIComponent(signalUrl)).toContain('trade');
      expect(decodeURIComponent(signalUrl)).toContain(
        '2026-01-01T00:00:00.000Z',
      );

      const countUrl = fetchMock.mock.calls[1][0] as string;
      expect(decodeURIComponent(countUrl)).toContain('trade');
    });

    it('passes action and affected area filters to Seq signal and count', async () => {
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Events: [] }),
          text: async () => '',
        })
        .mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => ({ Rows: 0 }),
        });

      await service.getAuditLogs(
        {
          page: 1,
          limit: 10,
          actionTypes: [EAuditAction.LOGIN],
          affectedAreas: [EAuditEntity.USER],
        },
        user,
      );

      const decodedSignal = decodeURIComponent(
        fetchMock.mock.calls[0][0] as string,
      ).replace(/\+/g, ' ');
      expect(decodedSignal).toContain("@Properties.actionType = 'login'");
      expect(decodedSignal).toContain("@Properties.entityType = 'user'");

      const decodedCount = decodeURIComponent(
        fetchMock.mock.calls[1][0] as string,
      ).replace(/\+/g, ' ');
      expect(decodedCount).toContain("@Properties.actionType = 'login'");
    });

    it('wraps Seq failures in InternalServerErrorException', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'boom',
        text: async () => 'fail',
      });

      await expect(
        service.getAuditLogs({ page: 1, limit: 10 }, user),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe('getAuditLogDetails', () => {
    const platformAdmin = {
      id: 1,
      firstName: 'Admin',
      lastName: 'User',
      email: 'a@example.com',
      roles: [{ role: ERole.PLATFORM_ADMINISTRATOR, roleAssignments: [] }],
    } as unknown as User;

    const divisionAdmin = {
      id: 2,
      firstName: 'Div',
      lastName: 'Admin',
      email: 'd@example.com',
      roles: [
        {
          role: ERole.DIVISION_ADMINISTRATOR,
          roleAssignments: [
            { entityType: EUserAssignment.DIVISION, entityId: 5 },
          ],
        },
      ],
    } as unknown as User;

    it('returns a fully-shaped details payload', async () => {
      const event = {
        Id: 'event-99',
        Timestamp: '2026-02-02T00:00:00Z',
        Properties: [
          { Name: 'auditLogType', Value: ELogType.AUDIT_LOG },
          { Name: 'serviceName', Value: 'operation-plan-be' },
          { Name: 'env', Value: 'testing' },
          { Name: 'actorId', Value: 5 },
          { Name: 'actorFullName', Value: 'Jane Doe' },
          { Name: 'actionType', Value: EAuditAction.UPDATE },
          { Name: 'entityType', Value: EAuditEntity.OBJECTIVE },
          { Name: 'entityName', Value: 'Increase Trade' },
          {
            Name: 'changes',
            Value: [{ field: 'name', oldValue: 'A', newValue: 'B' }],
          },
          { Name: 'metadata', Value: { divisionId: 5 } },
        ],
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        statusText: 'OK',
        json: async () => event,
      });
      userService.getUserWithNestedAssignments.mockResolvedValueOnce([
        { designation: 'BA - Dep1' },
      ]);

      const result = await service.getAuditLogDetails(
        'event-99',
        platformAdmin,
      );

      expect(result.id).toBe('event-99');
      expect(result.actor.designation).toBe('BA - Dep1');
      expect(result.actionType).toBe(EAuditAction.UPDATE);
      expect(result.affectedArea).toBe('objective');
      expect(result.changes).toEqual([
        { field: 'Name', oldValue: 'A', newValue: 'B' },
      ]);
      expect(result.details).toMatchObject({
        actionPerformedBy: {
          fullName: 'Jane Doe',
          designation: 'BA - Dep1',
        },
        snapshot: { name: 'Increase Trade' },
        changes: [{ field: 'Name', oldValue: 'A', newValue: 'B' }],
      });
      expect(result.details).not.toHaveProperty('entityType');
    });

    it('returns objective affected area when snapshot includes tierId', async () => {
      const event = {
        Id: 'event-tier',
        Timestamp: '2026-05-25T00:00:00Z',
        Properties: [
          { Name: 'auditLogType', Value: ELogType.AUDIT_LOG },
          { Name: 'serviceName', Value: 'operation-plan-be' },
          { Name: 'env', Value: 'testing' },
          { Name: 'actorId', Value: 5 },
          { Name: 'actorFullName', Value: 'Jane Doe' },
          { Name: 'actionType', Value: EAuditAction.CREATE },
          { Name: 'entityType', Value: EAuditEntity.OBJECTIVE },
          { Name: 'entityName', Value: 'Strategic Goal' },
          { Name: 'snapshot', Value: { tierId: 5, name: 'Strategic Goal' } },
        ],
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        statusText: 'OK',
        json: async () => event,
      });

      const result = await service.getAuditLogDetails(
        'event-tier',
        platformAdmin,
      );

      expect(result.affectedArea).toBe('objective');
    });

    it('surfaces updatedSections for OP plan UPDATE in details', async () => {
      const event = {
        Id: 'event-op',
        Timestamp: '2026-05-25T00:00:00Z',
        Properties: [
          { Name: 'auditLogType', Value: ELogType.AUDIT_LOG },
          { Name: 'serviceName', Value: 'operation-plan-be' },
          { Name: 'env', Value: 'testing' },
          { Name: 'actorId', Value: 5 },
          { Name: 'actorFullName', Value: 'Jane Doe' },
          { Name: 'actionType', Value: EAuditAction.UPDATE },
          { Name: 'entityType', Value: EAuditEntity.OP_PLAN },
          { Name: 'entityName', Value: 'FY26 Operational Plan' },
          { Name: 'snapshot', Value: { opPlanTitle: 'FY26 Operational Plan' } },
          {
            Name: 'updatedSections',
            Value: 'Division Goal, Work Programme',
          },
        ],
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        statusText: 'OK',
        json: async () => event,
      });

      const result = await service.getAuditLogDetails(
        'event-op',
        platformAdmin,
      );

      expect(result.details.updatedSections).toBe(
        'Division Goal, Work Programme',
      );
      expect(result.details.snapshot).toMatchObject({
        title: 'FY26 Operational Plan',
      });
    });

    it('throws ForbiddenException when a scoped admin tries to access an out-of-scope log', async () => {
      const event = {
        Id: 'event-99',
        Timestamp: '2026-02-02T00:00:00Z',
        Properties: [
          { Name: 'auditLogType', Value: ELogType.AUDIT_LOG },
          { Name: 'serviceName', Value: 'operation-plan-be' },
          { Name: 'env', Value: 'testing' },
          { Name: 'actorId', Value: 5 },
          { Name: 'actionType', Value: EAuditAction.UPDATE },
          { Name: 'entityType', Value: EAuditEntity.OBJECTIVE },
          { Name: 'metadata', Value: { divisionId: 99 } },
        ],
      };

      fetchMock.mockResolvedValueOnce({
        ok: true,
        statusText: 'OK',
        json: async () => event,
      });

      await expect(
        service.getAuditLogDetails('event-99', divisionAdmin),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it.each([
      [
        'another service',
        { serviceName: 'infopool-be', env: 'testing' },
        ELogType.AUDIT_LOG,
      ],
      [
        'another environment',
        { serviceName: 'operation-plan-be', env: 'production' },
        ELogType.AUDIT_LOG,
      ],
      [
        'a non-audit event',
        { serviceName: 'operation-plan-be', env: 'testing' },
        undefined,
      ],
    ])(
      'throws NotFoundException for an event from %s',
      async (_label, identity, auditLogType) => {
        const event = {
          Id: 'event-foreign',
          Timestamp: '2026-02-02T00:00:00Z',
          Properties: [
            ...(auditLogType
              ? [{ Name: 'auditLogType', Value: auditLogType }]
              : []),
            { Name: 'serviceName', Value: identity.serviceName },
            { Name: 'env', Value: identity.env },
            { Name: 'actorId', Value: 5 },
            { Name: 'actionType', Value: EAuditAction.UPDATE },
            { Name: 'entityType', Value: EAuditEntity.OBJECTIVE },
          ],
        };

        fetchMock.mockResolvedValueOnce({
          ok: true,
          statusText: 'OK',
          json: async () => event,
        });

        await expect(
          service.getAuditLogDetails('event-foreign', platformAdmin),
        ).rejects.toThrow(
          new NotFoundException(AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_NOT_FOUND),
        );
      },
    );

    it('throws NotFoundException when Seq returns 404', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      await expect(
        service.getAuditLogDetails('missing-event', platformAdmin),
      ).rejects.toMatchObject({
        response: AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_NOT_FOUND,
      });
    });

    it('throws NotFoundException when Seq returns 200 without event Id', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        statusText: 'OK',
        json: async () => ({}),
      });

      await expect(
        service.getAuditLogDetails('missing-event', platformAdmin),
      ).rejects.toMatchObject({
        response: AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_NOT_FOUND,
      });
    });

    it('wraps Seq fetch failures in InternalServerErrorException', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        statusText: 'fail',
      });

      await expect(
        service.getAuditLogDetails('event-x', platformAdmin),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  describe('export filters', () => {
    const platformAdmin = {
      id: 1,
      roles: [{ role: ERole.PLATFORM_ADMINISTRATOR, roleAssignments: [] }],
    } as unknown as User;

    it('resolveExportFilters sets dateFrom to 30 days ago when omitted', () => {
      const before = Date.now();
      const filters = service.resolveExportFilters({});
      const after = Date.now();

      expect(filters.dateFrom).toBeDefined();
      const fromMs = Date.parse(filters.dateFrom!);
      const expectedMs = Date.parse(getIsoDate30DaysAgo());
      expect(fromMs).toBeGreaterThanOrEqual(expectedMs - 1000);
      expect(fromMs).toBeLessThanOrEqual(after);
      expect(before).toBeLessThanOrEqual(after);
    });

    it('resolveExportFilters preserves an explicit dateFrom', () => {
      const filters = service.resolveExportFilters({
        dateFrom: '2026-01-01',
      });
      expect(filters.dateFrom).toBe('2026-01-01');
    });

    it('buildExportSeqQuery includes default date range when dateFrom is omitted', async () => {
      const seqQuery = await service.buildExportSeqQuery({}, platformAdmin);
      expect(seqQuery).toContain('@Timestamp >=');
    });

    it('buildExportSeqQuery preserves explicit date filters', async () => {
      const seqQuery = await service.buildExportSeqQuery(
        { dateFrom: '2026-05-01', dateTo: '2026-05-15' },
        platformAdmin,
      );
      expect(seqQuery).toContain("DateTime('2026-05-01T00:00:00.000Z')");
      expect(seqQuery).toContain("DateTime('2026-05-15T23:59:59.999Z')");
    });
  });

  describe('parseSeqCountResult', () => {
    it('parses Seq nested Rows [[n]]', () => {
      expect(service.parseSeqCountResult([[42]])).toBe(42);
    });

    it('parses scalar Rows', () => {
      expect(service.parseSeqCountResult(5)).toBe(5);
    });

    it('returns 0 for missing rows', () => {
      expect(service.parseSeqCountResult(undefined)).toBe(0);
    });
  });

  describe('list PDF export limits', () => {
    const platformAdmin = {
      id: 1,
      roles: [{ role: ERole.PLATFORM_ADMINISTRATOR, roleAssignments: [] }],
    } as unknown as User;

    it('throws PayloadTooLargeException when count exceeds PDF cap', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        statusText: 'OK',
        json: async () => ({ Rows: [[MAX_AUDIT_LOG_PDF_ROWS + 1]] }),
      });

      await expect(
        service.generateAuditLogPdf({}, platformAdmin, undefined),
      ).rejects.toMatchObject({
        response: AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_EXPORT_PDF_TOO_LARGE,
      });
    });

    it('rethrows NotFoundException from getAuditLogDetails in detail PDF export', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        statusText: 'OK',
        json: async () => ({}),
      });

      await expect(
        service.generateAuditLogDetailPdf('missing', platformAdmin, undefined),
      ).rejects.toMatchObject({
        response: AUDIT_LOG_ERROR_VOCABULARY.AUDIT_LOG_NOT_FOUND,
      });
    });
  });
});
