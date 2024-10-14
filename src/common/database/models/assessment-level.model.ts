import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { EAssessmentLevelType } from '@common/enums/assessment-level.enum';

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
}
