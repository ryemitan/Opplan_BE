import { SeqTransport } from '@datalust/winston-seq';
import { createLogger, format, Logger, transports } from 'winston';
import { Injectable, LoggerService } from '@nestjs/common';
import { AppConfigService } from '@modules/app-config/app-config.service';
import loggerConfiguration from '@modules/app-logger/logger-configuration';
import { ELogType } from '@common/enums/log-type.enum';

@Injectable()
export class AppLogger implements LoggerService {
  constructor(private readonly config: AppConfigService) {
    const seqServerUrl = this.config.seqServerUrl;
    const seqApiKey = this.config.seqApiKey;

    const baseTransports: Logger['transports'] = [
      new transports.Console(loggerConfiguration.local()),
    ];

    if (seqServerUrl) {
      baseTransports.push(
        new SeqTransport({
          serverUrl: seqServerUrl,
          apiKey: seqApiKey,
          onError: (e) => {
            // eslint-disable-next-line no-console
            console.error('Seq transport error', e);
          },
          handleExceptions: false,
          handleRejections: false,
          format: format.combine(
            format((info) =>
              info.auditLogType === ELogType.AUDIT_LOG ? info : false,
            )(),
            format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            format.json(),
          ),
        }),
      );
    }

    this.winston = createLogger({
      defaultMeta: {
        serviceName: this.config.seqServiceName,
        applicationName: this.config.seqApplicationName,
        env: this.config.appEnv,
      },
      transports: baseTransports,
    });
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
    if (this.isAuditLogPayload(data)) {
      this.winston.log('info', msg, data);
      return;
    }
    this.winston.log('info', msg, { meta: this.formatObject(data) });
  }

  error(msg: string, data: unknown = {}) {
    this.winston.log('error', msg, { meta: this.formatObject(data) });
  }

  warn(msg: string, data: unknown = {}) {
    this.winston.log('warn', msg, { meta: this.formatObject(data) });
  }

  private isAuditLogPayload(data: unknown): data is Record<string, unknown> {
    return (
      typeof data === 'object' &&
      data !== null &&
      (data as Record<string, unknown>).auditLogType === ELogType.AUDIT_LOG
    );
  }
}
