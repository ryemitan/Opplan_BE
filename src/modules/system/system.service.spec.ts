import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SystemService } from './system.service';
import { SystemSettingRepository } from './system-setting.repository';
import { EAllowedSystemSettingKeys } from './enums/allowed-system-settings-keys.enum';
import {
  OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT,
  OP_PLAN_ARCHIVE_RETENTION_YEARS_MIN,
} from '../../common/constanst/constants';
import { SYSTEM_ERROR_VOCABULARY } from '../../common/error-vocabularies/system.error.vocabulary';
import { SYSTEM_SETTING_UPDATED_EVENT } from './events/system.events';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditActorContextService } from '../audit-log/audit-actor-context.service';

const mockRepo = () => ({
  getSetting: jest.fn(),
  storeSetting: jest.fn(),
});

const mockEmitter = () => ({
  emit: jest.fn(),
});

describe('SystemService', () => {
  let service: SystemService;
  let repo: any;
  let emitter: any;
  let auditLogService: { logUpdate: jest.Mock };
  let auditActorContext: { forUser: jest.Mock };

  beforeEach(async () => {
    auditLogService = {
      logUpdate: jest.fn(),
    };
    auditActorContext = {
      forUser: jest.fn().mockResolvedValue(null),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        SystemService,
        { provide: SystemSettingRepository, useFactory: mockRepo },
        { provide: EventEmitter2, useFactory: mockEmitter },
        {
          provide: AuditLogService,
          useValue: {
            logCreate: jest.fn(),
            logUpdate: auditLogService.logUpdate,
            logDelete: jest.fn(),
            logAction: jest.fn(),
            diffChanges: jest.fn().mockReturnValue([]),
          },
        },
        {
          provide: AuditActorContextService,
          useValue: auditActorContext,
        },
      ],
    }).compile();

    service = moduleRef.get(SystemService);
    repo = moduleRef.get(SystemSettingRepository);
    emitter = moduleRef.get(EventEmitter2);
  });

  describe('storeSetting()', () => {
    it('persists the value and emits the setting-updated event', async () => {
      await service.storeSetting('some_key', '10');

      expect(repo.storeSetting).toHaveBeenCalledWith('some_key', '10');
      expect(emitter.emit).toHaveBeenCalledWith(SYSTEM_SETTING_UPDATED_EVENT, {
        key: 'some_key',
        value: '10',
      });
    });

    it('persists op_plan_archive_retention_years when value is a valid integer >= min', async () => {
      await service.storeSetting(
        EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        '5',
      );

      expect(repo.storeSetting).toHaveBeenCalledWith(
        EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        '5',
      );
      expect(emitter.emit).toHaveBeenCalledWith(SYSTEM_SETTING_UPDATED_EVENT, {
        key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        value: '5',
      });
    });

    it('accepts boundary value 3 for op_plan_archive_retention_years', async () => {
      await service.storeSetting(
        EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        '3',
      );

      expect(repo.storeSetting).toHaveBeenCalledWith(
        EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        '3',
      );
    });

    it('rejects op_plan_archive_retention_years below minimum', async () => {
      await expect(
        service.storeSetting(
          EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
          '2',
        ),
      ).rejects.toMatchObject({
        response: SYSTEM_ERROR_VOCABULARY.OP_PLAN_ARCHIVE_RETENTION_INVALID,
      });

      expect(repo.storeSetting).not.toHaveBeenCalled();
      expect(emitter.emit).not.toHaveBeenCalled();
    });

    it('rejects op_plan_archive_retention_years when not a positive integer string', async () => {
      await expect(
        service.storeSetting(
          EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
          '3.5',
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.storeSetting(
          EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
          'abc',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(repo.storeSetting).not.toHaveBeenCalled();
    });

    it('uses default archiving period as audit oldValue when unset in DB', async () => {
      repo.getSetting.mockResolvedValue({
        key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        value: null,
      });
      auditActorContext.forUser.mockResolvedValue({
        actor: { id: 1, fullName: 'Admin User' },
        actorRoles: ['Platform Administrator'],
      });

      await service.storeSetting(
        EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        '7',
      );

      expect(auditLogService.logUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          changes: [
            {
              field: 'archivingPeriod',
              oldValue: String(OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT),
              newValue: '7',
            },
          ],
          snapshot: expect.objectContaining({
            previousValue: String(OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT),
            newValue: '7',
          }),
        }),
      );
    });
  });

  describe('getSetting()', () => {
    it('returns default string for op_plan_archive_retention_years when unset', async () => {
      repo.getSetting.mockResolvedValue({
        key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        value: null,
      });

      await expect(
        service.getSetting(
          EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        ),
      ).resolves.toEqual({
        key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        value: String(OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT),
      });
    });

    it('returns repository value for support_email when unset', async () => {
      repo.getSetting.mockResolvedValue({
        key: EAllowedSystemSettingKeys.SUPPORT_EMAIL,
        value: null,
      });

      await expect(
        service.getSetting(EAllowedSystemSettingKeys.SUPPORT_EMAIL),
      ).resolves.toEqual({
        key: EAllowedSystemSettingKeys.SUPPORT_EMAIL,
        value: null,
      });
    });
  });

  describe('getArchiveRetentionYears()', () => {
    it('returns the stored integer value when it satisfies the minimum', async () => {
      repo.getSetting.mockResolvedValue({
        key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        value: '7',
      });

      await expect(service.getArchiveRetentionYears()).resolves.toBe(7);
    });

    it('returns default when value is null', async () => {
      repo.getSetting.mockResolvedValue({
        key: EAllowedSystemSettingKeys.OP_PLAN_ARCHIVE_RETENTION_YEARS,
        value: null,
      });

      await expect(service.getArchiveRetentionYears()).resolves.toBe(
        OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT,
      );
    });

    it('returns default when value is below minimum', async () => {
      repo.getSetting.mockResolvedValue({
        value: String(OP_PLAN_ARCHIVE_RETENTION_YEARS_MIN - 1),
      });

      await expect(service.getArchiveRetentionYears()).resolves.toBe(
        OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT,
      );
    });

    it('returns default when value is a non-integer string', async () => {
      repo.getSetting.mockResolvedValue({ value: 'abc' });

      await expect(service.getArchiveRetentionYears()).resolves.toBe(
        OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT,
      );
    });
  });
});
