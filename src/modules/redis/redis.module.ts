import { Module } from '@nestjs/common';
import { RedisModule } from '@nestjs-modules/ioredis';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { RedisService } from '@modules/redis/redis.service';

@Module({
  imports: [
    RedisModule.forRootAsync({
      useFactory: async (appConfigService: AppConfigService) => ({
        type: 'single',
        url: `${appConfigService.redisConfig.host}:${appConfigService.redisConfig.port}`,
        password: appConfigService.redisConfig.tlsEnabled
          ? appConfigService.redisConfig.passwordTLS
          : null,
        tls: appConfigService.redisConfig.tlsEnabled
          ? {
              rejectUnauthorized: false,
            }
          : undefined,
      }),
      inject: [AppConfigService],
    }),
  ],
  providers: [RedisService],
  exports: [RedisService],
})
export class OPRedisModule {}
