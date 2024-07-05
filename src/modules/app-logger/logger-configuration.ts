import { format } from 'winston';

export default {
  local: () => ({
    level: 'info',
    handleExceptions: true,
    format: format.combine(
      format((info) => ({ ...info, level: info.level.toUpperCase() }))(),
      format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss',
      }),
      format.colorize({ all: true }),
      format.printf((info) => {
        return `${info.timestamp}  [${info.level}]: ${info.message} ${info.meta || ''}`;
      }),
    ),
  }),
  server: ({ apiKey, serverUrl }: { apiKey: string; serverUrl: string }) => ({
    level: 'info',
    format: format.combine(
      format.json(),
      format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss',
      }),
    ),
    serverUrl,
    apiKey,
    onError: () => {},
    handleExceptions: true,
    handleRejections: true,
  }),
};
