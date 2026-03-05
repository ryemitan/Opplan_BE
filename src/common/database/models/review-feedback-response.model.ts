import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { User } from '@common/database/models/user.model';
import {
  BelongsTo,
  Column,
  ForeignKey,
  Model,
  Table,
} from 'sequelize-typescript';

@Table({ tableName: 'review_feedback_response' })
export class ReviewFeedbackResponse extends Model {
  @Column({ allowNull: false })
  content: string;

  @ForeignKey(() => ReviewFeedback)
  @Column({ allowNull: false })
  feedbackId: number;

  @ForeignKey(() => User)
  @Column({ allowNull: false })
  userId: number;

  @Column({ allowNull: false })
  leftBy: string;

  @BelongsTo(() => ReviewFeedback)
  feedback: ReviewFeedback;

  @BelongsTo(() => User)
  user: User;
}
