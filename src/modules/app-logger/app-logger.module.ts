import { Global, Module } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Global()
@Module({
  providers: [AppLogger],
  exports: [AppLogger],
})
export class AppLoggerModule {}
