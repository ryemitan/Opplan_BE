import { Injectable } from '@nestjs/common';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { User } from '@common/database/models/user.model';
import { PaginationDto } from '@common/validation/common.dto';

@Injectable()
export class OperationalPlanVersionService {
  constructor(
    private readonly operationalPlanVersionRepository: OperationalPlanVersionRepository,
  ) {}

  async createNewVersion(document: OperationPlan, user: User) {
    const previousVersion =
      await this.operationalPlanVersionRepository.findPreviousVersionByDocumentId(
        document._id as string,
      );

    let version: string;

    if (!previousVersion) {
      version = 'version 1';
    } else {
      const previousVersionNumber = +previousVersion.version.split(' ')[1];
      version = `version ${previousVersionNumber + 1}`;
    }

    const {
      _id: documentId,
      entityType,
      entityId,
      year,
      title,
      status,
      sections,
      changedByUser,
      createdByUser,
      onEdit,
    } = document;

    await this.operationalPlanVersionRepository.create({
      entityType,
      entityId,
      year,
      title,
      status,
      sections,
      changedByUser,
      createdByUser,
      onEdit,
      version,
      documentId,
      versionCreatedBy: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  }

  async getPreviousVersionsList(documentId: string, data: PaginationDto) {
    return this.operationalPlanVersionRepository.findAllAndCount(
      documentId,
      data,
    );
  }

  async addPreviousVersionsToOpPlans(operationalPlans: OperationPlan[]) {
    const opIds = operationalPlans.map((operationalPlan) =>
      operationalPlan._id.toString(),
    );
    const versions =
      await this.operationalPlanVersionRepository.findVersionsByDocumentId(
        opIds,
      );

    return operationalPlans.map((operationalPlanVersion) => ({
      ...operationalPlanVersion,
      previousVersions: versions[operationalPlanVersion._id.toString()],
    }));
  }
}
