import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SystemService } from './system.service';
import { SystemSettingRepository } from './system-setting.repository';
import { EAllowedSystemSettingKeys } from './enums/allowed-system-settings-keys.enum';
import {
  OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT,
  OP_PLAN_ARCHIVE_RETENTION_YEARS_MIN,
} from '../../common/constanst/constants';
import { SYSTEM_SETTING_UPDATED_EVENT } from './events/system.events';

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

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        SystemService,
        { provide: SystemSettingRepository, useFactory: mockRepo },
        { provide: EventEmitter2, useFactory: mockEmitter },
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
