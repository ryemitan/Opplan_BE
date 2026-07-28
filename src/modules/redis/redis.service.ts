import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { ERedisChannels } from '@common/enums/redis.enum';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ENodeEnv } from '@common/enums/node-env.enum';

export interface TemplateEditLock {
  id: number;
  firstName: string;
  lastName: string;
}

// Editing lock auto-releases when no auto-save refreshes it within this window.
// FE auto-saves every 10 minutes; the 11-minute window leaves a 1-minute margin
// for request latency so a live session never loses its lock between saves.
const TEMPLATE_EDIT_LOCK_TTL_SECONDS = 11 * 60;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor(
    private readonly appConfigService: AppConfigService,
    private readonly logger: AppLogger,
  ) {
    this.redis = new Redis(
      this.appConfigService.redisConfig.port,
      this.appConfigService.redisConfig.host,
      this.appConfigService.appEnv !== ENodeEnv.LOCAL
        ? {
            password: this.appConfigService.redisConfig.passwordTLS,
            tls: {
              rejectUnauthorized: false,
            },
          }
        : null,
    );

    this.redis.on('connect', () => {
      this.logger.log('Connected to Redis!');
    });

    this.redis.on('ready', () => {
      this.logger.log('Redis connection is ready!');
    });

    this.redis.on('error', (err) => {
      this.logger.error('Redis connection error:', err);
    });

    this.redis.on('close', () => {
      this.logger.log('Redis connection closed');
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => {});
  }

  getUserStartedOPEditRedisKey(operationPlanId: string): string {
    return `${ERedisChannels.USER_STARTED_OP_EDIT}:${operationPlanId}`;
  }

  async createRedisSubscriber(): Promise<Redis> {
    const duplicate = this.redis.duplicate();
    duplicate.on('connect', () => {
      this.logger.log('Duplicate Redis client connected');
    });
    return duplicate;
  }

  async publishRedisEvent(channel: string, message: string): Promise<void> {
    await this.redis.publish(channel, message);
  }

  async getEditingUsers(operationPlanId: string): Promise<string[]> {
    const key = this.getUserStartedOPEditRedisKey(operationPlanId);
    return this.redis.smembers(key);
  }

  async removeUserFromEditList(
    operationPlanId: string,
    userId: string,
  ): Promise<void> {
    const key = this.getUserStartedOPEditRedisKey(operationPlanId);
    await this.redis.srem(key, userId);
  }

  async addUserToEditList(
    operationPlanId: string,
    userId: string,
  ): Promise<void> {
    const key = this.getUserStartedOPEditRedisKey(operationPlanId);
    await this.redis.sadd(key, userId);
  }

  private getTemplateEditLockKey(templateId: string): string {
    return `${ERedisChannels.OP_PLAN_TEMPLATE_EDIT_LOCK}:${templateId}`;
  }

  /**
   * Atomically claim the lock only if it is currently free (or expired).
   * Returns true when claimed, false when another holder already owns it.
   */
  async acquireTemplateEditLockIfFree(
    templateId: string,
    holder: TemplateEditLock,
  ): Promise<boolean> {
    const result = await this.redis.set(
      this.getTemplateEditLockKey(templateId),
      JSON.stringify(holder),
      'EX',
      TEMPLATE_EDIT_LOCK_TTL_SECONDS,
      'NX',
    );
    return result === 'OK';
  }

  /**
   * Overwrite the lock and (re)start its TTL. Used to refresh the holder's
   * own lock on every auto-save.
   */
  async setTemplateEditLock(
    templateId: string,
    holder: TemplateEditLock,
  ): Promise<void> {
    await this.redis.set(
      this.getTemplateEditLockKey(templateId),
      JSON.stringify(holder),
      'EX',
      TEMPLATE_EDIT_LOCK_TTL_SECONDS,
    );
  }

  async getTemplateEditLock(
    templateId: string,
  ): Promise<TemplateEditLock | null> {
    const raw = await this.redis.get(this.getTemplateEditLockKey(templateId));
    return raw ? (JSON.parse(raw) as TemplateEditLock) : null;
  }

  async getTemplateEditLocks(
    templateIds: string[],
  ): Promise<Map<string, TemplateEditLock | null>> {
    const locks = new Map<string, TemplateEditLock | null>();
    if (!templateIds.length) {
      return locks;
    }
    const values = await this.redis.mget(
      templateIds.map((id) => this.getTemplateEditLockKey(id)),
    );
    templateIds.forEach((id, index) => {
      const raw = values[index];
      locks.set(id, raw ? (JSON.parse(raw) as TemplateEditLock) : null);
    });
    return locks;
  }

  async deleteTemplateEditLock(templateId: string): Promise<void> {
    await this.redis.del(this.getTemplateEditLockKey(templateId));
  }
}
