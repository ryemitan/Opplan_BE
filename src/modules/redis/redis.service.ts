import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { ERedisChannels } from '@common/enums/redis.enum';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ENodeEnv } from '@common/enums/node-env.enum';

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
}
