import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CrrDomain } from '@common/database/models/crr-domain.model';
import { CrrSubcategory } from '@common/database/models/crr-subcategory.model';
import { CrrGlSubheadVersion } from '@common/database/models/crr-gl-subhead-version.model';
import { CrrService } from './crr.service';
import { CrrDomainRepository } from './repositories/crr-domain.repository';
import { CrrSubcategoryRepository } from './repositories/crr-subcategory.repository';
import { CrrGlSubheadVersionRepository } from './repositories/crr-gl-subhead-version.repository';
import { CrrController } from './crr.controller';
import { UserModule } from '@modules/user/user.module';
import { FileModule } from '@modules/file/file.module';
import { CrrGlSubhead } from '@common/database/models/crr-gl-subhead.model';
import { CrrGlSubheadRepository } from './repositories/crr-gl-subhead.repository';
import { CrrGlSubheadVersionRowRepository } from './repositories/crr-gl-subhead-version-row.repository';
import { CrrGlSubheadVersionRow } from '@common/database/models/crr-gl-subhead-version-row.model';
import { Division } from '@common/database/models/division.model';
import { Department } from '@common/database/models/department.model';
import { DivisionRepository } from '@modules/division/division.repository';
import { DepartmentRepository } from '@modules/department/department.repository';

@Module({
  imports: [
    SequelizeModule.forFeature([
      CrrDomain,
      CrrSubcategory,
      CrrGlSubhead,
      CrrGlSubheadVersion,
      CrrGlSubheadVersionRow,
      Division,
      Department,
    ]),
    UserModule,
    FileModule,
  ],
  providers: [
    CrrService,
    CrrDomainRepository,
    CrrSubcategoryRepository,
    CrrGlSubheadRepository,
    CrrGlSubheadVersionRepository,
    CrrGlSubheadVersionRowRepository,
    DivisionRepository,
    DepartmentRepository,
  ],
  controllers: [CrrController],
  exports: [],
})
export class CrrModule {}
