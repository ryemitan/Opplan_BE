import { User } from '@common/database/models/user.model';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { EOperationalPlanReviewStage } from '@modules/operational-plan-review/enums/operational-plan-review-stage.enum';

@Table({ tableName: 'operational_plan_review' })
export class OperationalPlanReview extends Model {
  @Column({ allowNull: false })
  documentId: string;

  @ForeignKey(() => User)
  @Column({ allowNull: false })
  requesterId: number;

  @ForeignKey(() => User)
  @Column({ allowNull: true })
  reviewerId: number | null;

  @ForeignKey(() => OperationalPlanReview)
  @Column({ allowNull: true })
  previousReviewId: number;

  @Column({ allowNull: false, defaultValue: false })
  isClosed: boolean;

  @Column({
    allowNull: false,
    defaultValue: EOperationalPlanReviewStatus.PENDING,
  })
  status: EOperationalPlanReviewStatus;

  @Column({ allowNull: false })
  reviewStage: EOperationalPlanReviewStage;

  @BelongsTo(() => User, 'requesterId')
  requester?: User;

  @BelongsTo(() => User, 'reviewerId')
  reviewer?: User;

  @BelongsTo(() => OperationalPlanReview, 'previousReviewId')
  parentReview?: OperationalPlanReview;

  @HasMany(() => OperationalPlanReview, 'previousReviewId')
  childrenReviews?: OperationalPlanReview[];
}
