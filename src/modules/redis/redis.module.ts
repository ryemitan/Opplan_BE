import { Module } from '@nestjs/common';
import { RedisModule } from '@nestjs-modules/ioredis';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { RedisService } from '@modules/redis/redis.service';
import * as fs from 'fs';

@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class OPRedisModule {}
