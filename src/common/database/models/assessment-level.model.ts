import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';
import { Tier } from '@common/database/models/tier.model';

@Table({ tableName: 'assessment_level' })
export class AssessmentLevel extends Model {
  @Column({
    type: DataType.STRING,
    allowNull: false,
  })
  title: string;

  @Column({
    type: DataType.ENUM(...Object.values(EAssessmentLevelType)),
    allowNull: false,
  })
  type: EAssessmentLevelType;

  // Parent managed Tier (AOP-1234). Backfilled + set NOT NULL by migration.
  @ForeignKey(() => Tier)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  tierId: number;

  @BelongsTo(() => Tier)
  tier: Tier;
}
