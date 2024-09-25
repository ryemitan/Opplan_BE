import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OperationalPlanVersionService } from '@modules/operational-plan-version/operational-plan-version.service';

@ApiTags('OperationalPlanVersion')
@Controller('operational-plan-version')
export class OperationalPlanVersionController {
  constructor(
    protected readonly operationalPlanVersionService: OperationalPlanVersionService,
  ) {}
}
