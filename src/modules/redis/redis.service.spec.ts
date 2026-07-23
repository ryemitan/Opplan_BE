import { RedisService } from './redis.service';
import { ENodeEnv } from '@common/enums/node-env.enum';

const mockRedisInstance = {
  on: jest.fn(),
  set: jest.fn(),
  get: jest.fn(),
  mget: jest.fn(),
  del: jest.fn(),
};

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn(() => mockRedisInstance),
}));

describe('RedisService — template edit lock', () => {
  let service: RedisService;

  const holder = { id: 7, firstName: 'Ada', lastName: 'Lovelace' };
  const key = 'OP_PLAN_TEMPLATE_EDIT_LOCK:t1';

  beforeEach(() => {
    jest.clearAllMocks();

    const appConfigService = {
      redisConfig: { port: 6379, host: 'localhost', passwordTLS: 'tls' },
      appEnv: ENodeEnv.LOCAL,
    } as never;
    const logger = { log: jest.fn(), error: jest.fn() } as never;

    service = new RedisService(appConfigService, logger);
  });

  describe('acquireTemplateEditLockIfFree', () => {
    it('claims the lock with NX + EX and returns true on OK', async () => {
      mockRedisInstance.set.mockResolvedValue('OK');

      const result = await service.acquireTemplateEditLockIfFree('t1', holder);

      expect(result).toBe(true);
      expect(mockRedisInstance.set).toHaveBeenCalledWith(
        key,
        JSON.stringify(holder),
        'EX',
        11 * 60,
        'NX',
      );
    });

    it('returns false when the key already exists (NX miss)', async () => {
      mockRedisInstance.set.mockResolvedValue(null);

      const result = await service.acquireTemplateEditLockIfFree('t1', holder);

      expect(result).toBe(false);
    });
  });

  describe('setTemplateEditLock', () => {
    it('overwrites the lock and restarts the TTL (no NX)', async () => {
      mockRedisInstance.set.mockResolvedValue('OK');

      await service.setTemplateEditLock('t1', holder);

      expect(mockRedisInstance.set).toHaveBeenCalledWith(
        key,
        JSON.stringify(holder),
        'EX',
        11 * 60,
      );
    });
  });

  describe('getTemplateEditLock', () => {
    it('parses the stored holder when present', async () => {
      mockRedisInstance.get.mockResolvedValue(JSON.stringify(holder));

      await expect(service.getTemplateEditLock('t1')).resolves.toEqual(holder);
      expect(mockRedisInstance.get).toHaveBeenCalledWith(key);
    });

    it('returns null when the lock has expired / is absent', async () => {
      mockRedisInstance.get.mockResolvedValue(null);

      await expect(service.getTemplateEditLock('t1')).resolves.toBeNull();
    });
  });

  describe('getTemplateEditLocks', () => {
    it('returns an empty map without calling Redis for an empty id list', async () => {
      const result = await service.getTemplateEditLocks([]);

      expect(result.size).toBe(0);
      expect(mockRedisInstance.mget).not.toHaveBeenCalled();
    });

    it('maps each id to its parsed holder or null', async () => {
      mockRedisInstance.mget.mockResolvedValue([JSON.stringify(holder), null]);

      const result = await service.getTemplateEditLocks(['t1', 't2']);

      expect(mockRedisInstance.mget).toHaveBeenCalledWith([
        'OP_PLAN_TEMPLATE_EDIT_LOCK:t1',
        'OP_PLAN_TEMPLATE_EDIT_LOCK:t2',
      ]);
      expect(result.get('t1')).toEqual(holder);
      expect(result.get('t2')).toBeNull();
    });
  });

  describe('deleteTemplateEditLock', () => {
    it('deletes the lock key', async () => {
      mockRedisInstance.del.mockResolvedValue(1);

      await service.deleteTemplateEditLock('t1');

      expect(mockRedisInstance.del).toHaveBeenCalledWith(key);
    });
  });
});
