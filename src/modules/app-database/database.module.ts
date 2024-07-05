import { AppConfigService } from '@modules/app-config/app-config.service';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: async (appConfigService: AppConfigService) => ({
        uri: appConfigService.mongoConnectionUrl,
      }),
      inject: [AppConfigService],
    }),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}
