import { databaseModels } from '@common/database/models';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { JobTitleModule } from '@modules/job-title/job-title.module';
import { Module } from '@nestjs/common';
import { UserModule } from '@modules/user/user.module';
import { ConfigModule } from '@nestjs/config';
import { AppConfigModule } from '@modules/app-config/app-config.module';
import { AppLoggerModule } from '@modules/app-logger/app-logger.module';
import { MongooseModule } from '@nestjs/mongoose';
import { SequelizeModule } from '@nestjs/sequelize';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';
import { loadConfig } from '@modules/app-config/configuration-loader';
import * as fs from 'fs';
import { ENodeEnv } from '@common/enums/node-env.enum';
import { VersionModule } from '@modules/version/version.module';

const caCertPath = '../../global-bundle.pem';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [() => loadConfig()],
    }),
    MongooseModule.forRootAsync({
      useFactory: async (appConfigService: AppConfigService) => ({
        uri: appConfigService.mongoConfig,
        serverSelectionTimeoutMS: 5000, // 5 seconds
        useNewUrlParser: true,
        useUnifiedTopology: true,
        ssl: true,
        sslValidate: false,
        sslCA: fs.readFileSync(caCertPath, 'utf-8'),
      }),
      inject: [AppConfigService],
    }),
    SequelizeModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (appConfigService: AppConfigService) => {
        return {
          dialect: 'postgres',
          host: appConfigService.postgresConfig.host,
          port: appConfigService.postgresConfig.port,
          username: appConfigService.postgresConfig.username,
          password: appConfigService.postgresConfig.password,
          database: appConfigService.postgresConfig.database,
          logging: appConfigService.postgresConfig.logging,
          models: databaseModels,
          dialectOptions: [
            ENodeEnv.PRODUCTION,
            ENodeEnv.DEVELOP,
            ENodeEnv.LOCAL,
          ].includes(appConfigService.appEnv)
            ? {
                ssl: {
                  require: true,
                  rejectUnauthorized: false,
                  ca: fs.existsSync(caCertPath)
                    ? fs.readFileSync(caCertPath).toString()
                    : null,
                },
              }
            : null,
        };
      },
      inject: [AppConfigService],
    }),
    AppConfigModule,
    AppLoggerModule,
    UserModule,
    ClusterModule,
    DivisionModule,
    DepartmentModule,
    JobTitleModule,
    VersionModule,
  ],
})
export class AppModule {}
