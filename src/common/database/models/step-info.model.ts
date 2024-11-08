import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { ActivityStep } from '@common/database/models/activity-step.model';
import { EStepStatus } from '@modules/progress-reporting/enums/step-status.enum';

@Table({ tableName: 'step_info' })
export class StepInfo extends Model {
  @ForeignKey(() => ActivityStep)
  @Column({ allowNull: false })
  stepId: number;

  @Column({ allowNull: false })
  status: EStepStatus;

  @Column({ allowNull: false })
  timeSpent: number;

  @Column({ allowNull: true })
  budgetSpent?: number;

  @Column({ allowNull: false })
  description: string;

  @BelongsTo(() => ActivityStep)
  activityStep: ActivityStep;
}
