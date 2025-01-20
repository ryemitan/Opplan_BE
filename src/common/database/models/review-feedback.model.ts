import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { User } from '@common/database/models/user.model';
import {
  BelongsTo,
  Column,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { ReviewFeedbackResponse } from '@common/database/models/review-feedback-response.model';

@Table({ tableName: 'review_feedback' })
export class ReviewFeedback extends Model {
  @Column({ allowNull: false })
  content: string;

  @ForeignKey(() => OperationalPlanReview)
  @Column({ allowNull: false })
  reviewId: number;

  @ForeignKey(() => User)
  @Column({ allowNull: false })
  userId: number;

  @Column({ allowNull: false })
  leftBy: string;

  @BelongsTo(() => OperationalPlanReview)
  review: OperationalPlanReview;

  @BelongsTo(() => User)
  user: User;

  @HasMany(() => ReviewFeedbackResponse)
  responses: ReviewFeedbackResponse[];
}
