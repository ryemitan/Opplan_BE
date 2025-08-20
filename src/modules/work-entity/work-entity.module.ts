import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { UserModule } from '@modules/user/user.module';
import { WorkEntityType } from '@common/database/models/work-entity-type.model';
import { WorkEntity } from '@common/database/models/work-entity.model';
import { WorkEntityRepository } from './work-entity.repository';
import { WorkEntityController } from './work-entity.controller';
import { WorkEntityService } from './work-entity.service';

@Module({
  imports: [
    SequelizeModule.forFeature([WorkEntityType, WorkEntity]),
    UserModule,
  ],
  providers: [WorkEntityService, WorkEntityRepository],
  controllers: [WorkEntityController],
  exports: [WorkEntityService, WorkEntityRepository],
})
export class WorkEntityModule {}
