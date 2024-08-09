import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({ tableName: 'review_feedback' })
export class ReviewFeedback extends Model {
  @Column({ allowNull: false })
  content: string;

  @ForeignKey(() => OperationalPlanReview)
  @Column({ allowNull: false })
  reviewId: number;

  @BelongsTo(() => OperationalPlanReview)
  review: OperationalPlanReview;
}
