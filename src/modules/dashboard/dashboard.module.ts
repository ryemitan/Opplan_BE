import { Module } from '@nestjs/common';
import { DashboardController } from '@modules/dashboard/dashboard.controller';
import { DashboardService } from '@modules/dashboard/dashboard.service';
import { HttpModule } from '@nestjs/axios';
import { UserModule } from '@modules/user/user.module';
import { PdfModule } from '@modules/pdf/pdf.module';

@Module({
  imports: [HttpModule, UserModule, PdfModule],
  providers: [DashboardService],
  controllers: [DashboardController],
})
export class DashboardModule {}
