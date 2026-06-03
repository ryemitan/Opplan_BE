import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OperationPlanArchiveService } from './operation-plan-archive.service';
import { OperationPlanRepository } from '../operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '../operation-plan/repositories/operation-plan-copy.repository';
import { OperationPlanService } from '../operation-plan/operation-plan.service';
import { SystemService } from '../system/system.service';
import { AppLogger } from '../app-logger/app-logger.service';
import { EArchiveReason } from '../operation-plan/enums/archive-reason.enum';
import { OP_PLAN_ARCHIVE_ERROR_VOCABULARY } from '../../common/error-vocabularies/op-plan-archive.error.vocabulary';
import { EAllowedSystemSettingKeys } from '../system/enums/allowed-system-settings-keys.enum';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';

const mockOperationPlanRepository = () => ({
  findOne: jest.fn(),
  markArchived: jest.fn(),
  markUnarchived: jest.fn(),
  findPlansEligibleForAutoArchive: jest.fn(),
});

const mockOperationPlanCopyRepository = () => ({
  countCopiesByMainOpId: jest.fn(),
});

const mockOperationPlanService = () => ({
  discardAllCopiesForOp: jest.fn(),
});

const mockSystemService = () => ({
  getArchiveRetentionYears: jest.fn(),
});

const mockLogger = () => ({
  log: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
});

describe('OperationPlanArchiveService', () => {
  const CURRENT_YEAR = new Date().getFullYear();

  let service: OperationPlanArchiveService;
  let opRepo: any;
  let copyRepo: any;
  let opService: any;
  let systemService: any;

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        OperationPlanArchiveService,
        {
          provide: OperationPlanRepository,
          useFactory: mockOperationPlanRepository,
        },
        {
          provide: OperationPlanCopyRepository,
          useFactory: mockOperationPlanCopyRepository,
        },
        {
          provide: OperationPlanService,
          useFactory: mockOperationPlanService,
        },
        { provide: SystemService, useFactory: mockSystemService },
        { provide: AppLogger, useFactory: mockLogger },
        {
          provide: AuditLogService,
          useValue: {
            logCreate: jest.fn(),
            logUpdate: jest.fn(),
            logDelete: jest.fn(),
            logAction: jest.fn(),
            diffChanges: jest.fn().mockReturnValue([]),
          },
        },
        {
          provide: AuditActorContextService,
          useValue: {
            forUser: jest
              .fn()
              .mockImplementation(async (u?: { id?: number }) =>
                u?.id
                  ? {
                      actor: {
                        id: u.id,
                        firstName: 'T',
                        lastName: 'U',
                        email: 't@example.com',
                      },
                      actorRoles: ['PLATFORM_ADMINISTRATOR'],
                    }
                  : null,
              ),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(OperationPlanArchiveService);
    opRepo = moduleRef.get(OperationPlanRepository);
    copyRepo = moduleRef.get(OperationPlanCopyRepository);
    opService = moduleRef.get(OperationPlanService);
    systemService = moduleRef.get(SystemService);
  });

  describe('isArchivable()', () => {
    it('returns PLAN_NOT_FOUND when plan is missing', async () => {
      const result = await service.isArchivable(null);
      expect(result.ok).toBe(false);
      expect(result.reason).toEqual(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_NOT_FOUND,
      );
    });

    it('returns PLAN_ALREADY_ARCHIVED when plan.isArchived is true', async () => {
      const plan: any = {
        _id: 'a',
        isArchived: true,
        year: CURRENT_YEAR - 2,
      };
      const result = await service.isArchivable(plan);
      expect(result.ok).toBe(false);
      expect(result.reason).toEqual(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_ALREADY_ARCHIVED,
      );
    });

    it('returns CANNOT_ARCHIVE_CURRENT_OR_FUTURE_YEAR when plan.year is current year', async () => {
      const plan: any = {
        _id: 'a',
        isArchived: false,
        year: CURRENT_YEAR,
      };
      const result = await service.isArchivable(plan);
      expect(result.ok).toBe(false);
      expect(result.reason).toEqual(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.CANNOT_ARCHIVE_CURRENT_OR_FUTURE_YEAR,
      );
    });

    it('returns CANNOT_ARCHIVE_CURRENT_OR_FUTURE_YEAR when plan.year is future', async () => {
      const plan: any = {
        _id: 'a',
        isArchived: false,
        year: CURRENT_YEAR + 1,
      };
      const result = await service.isArchivable(plan);
      expect(result.ok).toBe(false);
      expect(result.reason).toEqual(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.CANNOT_ARCHIVE_CURRENT_OR_FUTURE_YEAR,
      );
    });

    it('returns PLAN_HAS_UNPUBLISHED_CHANGES when copies exist', async () => {
      const plan: any = {
        _id: { toString: () => 'abc' },
        isArchived: false,
        year: CURRENT_YEAR - 1,
      };
      copyRepo.countCopiesByMainOpId.mockResolvedValue(2);

      const result = await service.isArchivable(plan);
      expect(result.ok).toBe(false);
      expect(result.reason).toEqual(
        OP_PLAN_ARCHIVE_ERROR_VOCABULARY.PLAN_HAS_UNPUBLISHED_CHANGES,
      );
    });

    it('returns ok when all conditions pass', async () => {
      const plan: any = {
        _id: { toString: () => 'abc' },
        isArchived: false,
        year: CURRENT_YEAR - 1,
      };
      copyRepo.countCopiesByMainOpId.mockResolvedValue(0);

      const result = await service.isArchivable(plan);
      expect(result.ok).toBe(true);
      expect(result.reason).toBeUndefined();
    });
  });

  describe('archiveManual()', () => {
    const user: any = { id: 42 };

    it('throws NotFoundException if plan does not exist', async () => {
      opRepo.findOne.mockResolvedValue(null);

      await expect(service.archiveManual('missing', user)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException if plan is already archived', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'a' },
        isArchived: true,
        year: CURRENT_YEAR - 2,
      });

      await expect(service.archiveManual('a', user)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException for current-year plan', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'a' },
        isArchived: false,
        year: CURRENT_YEAR,
      });
      copyRepo.countCopiesByMainOpId.mockResolvedValue(0);

      await expect(service.archiveManual('a', user)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws ForbiddenException when unpublished changes exist', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'a' },
        isArchived: false,
        year: CURRENT_YEAR - 1,
      });
      copyRepo.countCopiesByMainOpId.mockResolvedValue(1);

      await expect(service.archiveManual('a', user)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('archives a valid plan with reason MANUAL and user id', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'a' },
        isArchived: false,
        year: CURRENT_YEAR - 1,
      });
      copyRepo.countCopiesByMainOpId.mockResolvedValue(0);
      opRepo.markArchived.mockResolvedValue({
        _id: 'a',
        isArchived: true,
        archivedAt: new Date(),
      });

      await service.archiveManual('a', user);

      expect(opRepo.markArchived).toHaveBeenCalledWith(
        'a',
        EArchiveReason.MANUAL,
        user.id,
      );
    });
  });

  describe('unarchiveManual()', () => {
    const user: any = { id: 42 };

    it('throws NotFoundException if plan does not exist', async () => {
      opRepo.findOne.mockResolvedValue(null);

      await expect(service.unarchiveManual('missing', user)).rejects.toThrow(
        NotFoundException,
      );
      expect(opRepo.markUnarchived).not.toHaveBeenCalled();
    });

    it('throws BadRequestException if plan is not archived', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'a' },
        isArchived: false,
        year: CURRENT_YEAR - 1,
      });

      await expect(service.unarchiveManual('a', user)).rejects.toThrow(
        BadRequestException,
      );
      expect(opRepo.markUnarchived).not.toHaveBeenCalled();
    });

    it('calls markUnarchived after auto-archive and returns updated plan', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'plan-1' },
        isArchived: true,
        year: CURRENT_YEAR - 5,
        archiveReason: EArchiveReason.AUTO,
      });
      const updatedAt = new Date('2026-01-02T00:00:00.000Z');
      opRepo.markUnarchived.mockResolvedValue({
        _id: { toString: () => 'plan-1' },
        isArchived: false,
        exemptFromAutoArchive: true,
        updatedAt,
      });

      const result = await service.unarchiveManual('plan-1', user);

      expect(opRepo.markUnarchived).toHaveBeenCalledWith('plan-1');
      expect(result.isArchived).toBe(false);
      expect(result.exemptFromAutoArchive).toBe(true);
    });

    it('calls markUnarchived after manual archive', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'plan-2' },
        isArchived: true,
        year: CURRENT_YEAR - 2,
        archiveReason: EArchiveReason.MANUAL,
      });
      opRepo.markUnarchived.mockResolvedValue({
        _id: { toString: () => 'plan-2' },
        isArchived: false,
        exemptFromAutoArchive: false,
      });

      await service.unarchiveManual('plan-2', user);

      expect(opRepo.markUnarchived).toHaveBeenCalledWith('plan-2');
    });

    it('throws NotFoundException when markUnarchived returns null', async () => {
      opRepo.findOne.mockResolvedValue({
        _id: { toString: () => 'gone' },
        isArchived: true,
        archiveReason: EArchiveReason.MANUAL,
      });
      opRepo.markUnarchived.mockResolvedValue(null);

      await expect(service.unarchiveManual('gone', user)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('archiveAutomatic()', () => {
    it('computes threshold = currentYear - retentionYears and archives plans at boundary', async () => {
      systemService.getArchiveRetentionYears.mockResolvedValue(5);
      opRepo.findPlansEligibleForAutoArchive.mockResolvedValue([
        { _id: { toString: () => 'plan-1' }, year: CURRENT_YEAR - 5 },
      ]);
      opService.discardAllCopiesForOp.mockResolvedValue(0);
      opRepo.markArchived.mockResolvedValue({});

      const result = await service.archiveAutomatic();

      const expectedThreshold = CURRENT_YEAR - 5;
      expect(opRepo.findPlansEligibleForAutoArchive).toHaveBeenCalledWith(
        expectedThreshold,
      );
      expect(opService.discardAllCopiesForOp).toHaveBeenCalledWith('plan-1');
      expect(opRepo.markArchived).toHaveBeenCalledWith(
        'plan-1',
        EArchiveReason.AUTO,
        null,
      );
      expect(result.archivedCount).toBe(1);
    });

    it('skips when there are no eligible plans', async () => {
      systemService.getArchiveRetentionYears.mockResolvedValue(5);
      opRepo.findPlansEligibleForAutoArchive.mockResolvedValue([]);

      const result = await service.archiveAutomatic();

      expect(result.archivedCount).toBe(0);
      expect(opRepo.markArchived).not.toHaveBeenCalled();
    });

    it('continues archiving remaining plans when one fails', async () => {
      systemService.getArchiveRetentionYears.mockResolvedValue(5);
      opRepo.findPlansEligibleForAutoArchive.mockResolvedValue([
        { _id: { toString: () => 'plan-1' }, year: CURRENT_YEAR - 6 },
        { _id: { toString: () => 'plan-2' }, year: CURRENT_YEAR - 7 },
      ]);
      opService.discardAllCopiesForOp
        .mockRejectedValueOnce(new Error('discard failed'))
        .mockResolvedValueOnce(0);
      opRepo.markArchived.mockResolvedValue({});

      const result = await service.archiveAutomatic();

      expect(result.archivedCount).toBe(1);
      expect(opRepo.markArchived).toHaveBeenCalledTimes(1);
      expect(opRepo.markArchived).toHaveBeenCalledWith(
        'plan-2',
        EArchiveReason.AUTO,
        null,
      );
    });
  });

  describe('onSystemSettingUpdated()', () => {
    it('ignores unrelated setting keys', async () => {
      const spy = jest
        .spyOn(service, 'archiveAutomatic')
        .mockResolvedValue({ archivedCount: 0 });

      await service.onSystemSettingUpdated({
        key: EAllowedSystemSettingKeys.SUPPORT_EMAIL,
        value: 'a@b.com',
      });

      expect(spy).not.toHaveBeenCalled();
    });

    it('triggers archiveAutomatic when retention setting changes', async () => {
      const spy = jest
        .spyOn(service, 'archiveAutomatic')
        .mockResolvedValue({ archivedCount: 3 });

      await service.onSystemSettingUpdated({
        key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        value: '3',
      });

      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('swallows errors from archiveAutomatic', async () => {
      jest
        .spyOn(service, 'archiveAutomatic')
        .mockRejectedValue(new Error('boom'));

      await expect(
        service.onSystemSettingUpdated({
          key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
          value: '3',
        }),
      ).resolves.toBeUndefined();
    });
  });
});
