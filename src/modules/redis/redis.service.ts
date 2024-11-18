import { Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { ERedisChannels } from '@common/enums/redis.enum';

@Injectable()
export class RedisService {
  constructor(@InjectRedis() private readonly redis: Redis) {}
  getUserStartedOPEditRedisKey(operationPlanId: string) {
    return `${ERedisChannels.USER_STARTED_OP_EDIT}:${operationPlanId}`;
  }

  async createRedisSubscriber(): Promise<Redis> {
    return this.redis.duplicate();
  }

  async publishRedisEvent(channel: string, message: string) {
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
