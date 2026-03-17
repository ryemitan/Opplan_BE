import { JobTitle } from '@common/database/models/job-title.model';
import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { UserRole } from '@common/database/models/user-role.model';
import { FindOptions } from 'sequelize';
import {
  BeforeFind,
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  Table,
} from 'sequelize-typescript';
import { Unit } from '@common/database/models/unit.model';

@Table({ tableName: 'user' })
export class User extends Model {
  @Column({ allowNull: false })
  firstName: string;

  @Column({ allowNull: false })
  lastName: string;

  @Column({ allowNull: false, unique: true })
  email: string;

  @Column({ allowNull: false, defaultValue: true })
  isActive: boolean;

  @Column({ allowNull: false, unique: true })
  employeeId: string;

  @Column({ allowNull: true, type: DataType.BIGINT })
  currentAuthTime: number | null;

  @HasMany(() => UserRole, { foreignKey: 'userId' })
  roles: UserRole[];

  @ForeignKey(() => JobTitle)
  @Column({ allowNull: false })
  jobTitleId: number;

  @BelongsTo(() => JobTitle)
  jobTitle: JobTitle;

  @HasMany(() => OperationalPlanReview, 'requesterId')
  requestedReviews: OperationalPlanReview[];

  @HasMany(() => Unit)
  headedUnits: Unit[];

  @HasMany(() => ReviewFeedback)
  reviewFeedbacks: ReviewFeedback[];

  @BeforeFind
  static addIsActiveTrue(options: FindOptions) {
    const isActive =
      options.where && typeof options.where['isActive'] === 'boolean'
        ? options.where['isActive']
        : true;
    options.where = {
      ...options.where,
      isActive,
    };
  }
}
