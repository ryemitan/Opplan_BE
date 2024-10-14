import { Department } from '@common/database/models/department.model';
import { Division } from '@common/database/models/division.model';
import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { User } from '@common/database/models/user.model';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  HasOne,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({ tableName: 'operational_plan_review' })
export class OperationalPlanReview extends Model {
  @Column({ allowNull: false })
  documentId: string;

  @ForeignKey(() => User)
  @Column({ allowNull: false })
  requesterId: number;

  @ForeignKey(() => OperationalPlanReview)
  @Column({ allowNull: true })
  linkedReviewId: string;

  @Column({ allowNull: false, defaultValue: false })
  isFinalReview: boolean;

  @Column({ allowNull: false, defaultValue: false })
  isClosed: boolean;

  @Column({ allowNull: false })
  entityId: number;

  @Column({ allowNull: false })
  entityType: EOperationPlanEntityType;

  @Column({
    allowNull: false,
    defaultValue: EOperationalPlanReviewStatus.PENDING,
  })
  status: EOperationalPlanReviewStatus;

  @BelongsTo(() => User, 'requesterId')
  requester: User;

  @BelongsTo(() => OperationalPlanReview, 'linkedReviewId')
  parentReview: OperationalPlanReview;

  @HasMany(() => OperationalPlanReview, 'linkedReviewId')
  childrenReviews: OperationalPlanReview[];

  @HasOne(() => ReviewFeedback)
  feedback: ReviewFeedback;

  @BelongsTo(() => Division, {
    foreignKey: 'entityId',
    constraints: false,
  })
  division: Division;

  @BelongsTo(() => Department, {
    foreignKey: 'entityId',
    constraints: false,
  })
  department: Department;
}
