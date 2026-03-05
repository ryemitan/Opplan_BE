// import { SeqTransport } from '@datalust/winston-seq';
import { createLogger, Logger, transports } from 'winston';
import { Injectable, LoggerService } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import loggerConfiguration from '@modules/app-logger/logger-configuration';
// import { ENodeEnv } from '@common/enums/node-env.enum';

@Injectable()
export class AppLogger implements LoggerService {
  constructor(private readonly config: AppConfigService) {
    this.winston = createLogger({
      defaultMeta: {
        application: this.config.appName,
        env: this.config.appEnv,
      },
      transports: [new transports.Console(loggerConfiguration.local())],
    });

    // if (this.config.appEnv !== ENodeEnv.LOCAL) {
    //   this.winston.clear();
    //   this.winston.add(
    //     new SeqTransport(
    //       loggerConfiguration.server({
    //         apiKey: this.config.seqApiKey,
    //         serverUrl: this.config.seqServerUrl,
    //       }),
    //     ),
    //   );
    // }
  }

  private readonly winston: Logger;

  private readonly formatObject = (param: unknown) => {
    if (param instanceof Error) {
      return JSON.stringify({
        name: param.name,
        message: param.message,
        stack: param.stack,
      });
    }

    if (param instanceof Object) {
      return JSON.stringify(param);
    }
    return param;
  };

  log(msg: string, data: unknown = {}) {
    this.winston.log('info', msg, { meta: this.formatObject(data) });
  }

  error(msg: string, data: unknown = {}) {
    this.winston.log('error', msg, { meta: this.formatObject(data) });
  }

  warn(msg: string, data: unknown = {}) {
    this.winston.log('warn', msg, { meta: this.formatObject(data) });
  }
}
