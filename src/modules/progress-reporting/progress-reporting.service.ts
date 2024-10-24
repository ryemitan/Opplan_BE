import { Injectable } from '@nestjs/common';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';

@Injectable()
export class ProgressReportingService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
  ) {}

  async getList() {
    const OPs = await this.operationPlanRepository.findAll();
    const sections = OPs.map((op) => op.sections['section4']);
    const sectionEntities = sections.map((section) => section.entities);

    return sectionEntities.filter((entities) => entities.length);
  }
}
