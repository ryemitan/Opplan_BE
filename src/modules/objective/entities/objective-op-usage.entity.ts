import { ApiProperty } from '@nestjs/swagger';
import {
  TObjectiveOpUsageFlags,
  TRetireDisabledReason,
} from '@modules/objective/helpers/objective-op-usage.helper';

export class ObjectiveOpUsageEntity implements TObjectiveOpUsageFlags {
  @ApiProperty()
  isUsedInActiveOp: boolean;

  @ApiProperty()
  isUsedInPastOp: boolean;

  @ApiProperty()
  showRetireInfoIcon: boolean;

  @ApiProperty()
  canRetire: boolean;

  @ApiProperty({
    enum: ['active', 'active_children', 'never_used'],
    nullable: true,
  })
  retireDisabledReason: TRetireDisabledReason;

  constructor(flags: TObjectiveOpUsageFlags) {
    this.isUsedInActiveOp = flags.isUsedInActiveOp;
    this.isUsedInPastOp = flags.isUsedInPastOp;
    this.showRetireInfoIcon = flags.showRetireInfoIcon;
    this.canRetire = flags.canRetire;
    this.retireDisabledReason = flags.retireDisabledReason;
  }
}
