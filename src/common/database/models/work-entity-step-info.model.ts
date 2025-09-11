import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';
import { EStepStatus } from '@modules/progress-reporting/enums/step-status.enum';
import { WorkEntityStep } from './work-entity-step.model';

@Table({ tableName: 'work_entity_step_info' })
export class WorkEntityStepInfo extends Model {
  @ForeignKey(() => WorkEntityStep)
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

  @BelongsTo(() => WorkEntityStep)
  workEntityStep: WorkEntityStep;
}
