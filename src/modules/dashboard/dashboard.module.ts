import { Module } from '@nestjs/common';
import { DashboardController } from '@modules/dashboard/dashboard.controller';
import { DashboardService } from '@modules/dashboard/dashboard.service';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [UserModule],
  providers: [DashboardService],
  controllers: [DashboardController],
})
export class DashboardModule {}
