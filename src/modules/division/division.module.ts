import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { DivisionRepository } from '@modules/division/repositories/division.repository';
import { DivisionPersonalAssistantRepository } from '@modules/division/repositories/division-personal-assistant.repository';
import { Division } from '@common/database/models/division.model';
import { DivisionPersonalAssistant } from '@common/database/models/division-personal-assistant.model';
import { DivisionService } from '@modules/division/division.service';
import { ClusterModule } from '@modules/cluster/cluster.module';
import { DivisionController } from '@modules/division/division.controller';

@Module({
  imports: [
    SequelizeModule.forFeature([Division, DivisionPersonalAssistant]),
    UserModule,
    ClusterModule,
  ],
  providers: [
    DivisionRepository,
    DivisionPersonalAssistantRepository,
    DivisionService,
  ],
  controllers: [DivisionController],
  exports: [DivisionService],
})
export class DivisionModule {}
