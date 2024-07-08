import { AppConfigService } from '@modules/app-config/app-config.service';
import { Module } from '@nestjs/common';
import { UserModule } from '@modules/user/user.module';
import { ConfigModule } from '@nestjs/config';
import configurationLoader from '@modules/app-config/configuration-loader';
import { AppConfigModule } from '@modules/app-config/app-config.module';
import { AppLoggerModule } from '@modules/app-logger/app-logger.module';
import { MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configurationLoader],
    }),
    MongooseModule.forRootAsync({
      useFactory: async (appConfigService: AppConfigService) => ({
        uri: appConfigService.mongoConnectionUrl,
      }),
      inject: [AppConfigService],
    }),
    AppConfigModule,
    AppLoggerModule,
    UserModule,
  ],
})
export class AppModule {}
