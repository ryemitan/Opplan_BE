import { Injectable } from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';

@Injectable()
export class ProgressReportingService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
  ) {}

  async getList() {
    return this.operationPlanRepository.findAll();
  }
}
