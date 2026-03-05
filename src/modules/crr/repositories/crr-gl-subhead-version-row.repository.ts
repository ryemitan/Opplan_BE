import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { CrrGlSubheadVersionRow } from '@common/database/models/crr-gl-subhead-version-row.model';

@Injectable()
export class CrrGlSubheadVersionRowRepository extends PostgresAbstractRepository<CrrGlSubheadVersionRow> {
  constructor(
    @InjectModel(CrrGlSubheadVersionRow)
    private readonly crrGlSubheadVersionRowModel: typeof CrrGlSubheadVersionRow,
    private readonly sequelize: Sequelize,
  ) {
    super(crrGlSubheadVersionRowModel);
  }
}
