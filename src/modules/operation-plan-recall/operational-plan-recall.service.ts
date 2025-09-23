import { Injectable, BadRequestException } from '@nestjs/common';
import { OPRecallRepository } from './operational-plan-recall.repository';
import { ERole } from '@modules/user-role/enums/role.enum';
import { EOperationalPlanReviewStage } from '../operational-plan-review/enums/operational-plan-review-stage.enum';
import { RecallResult } from './interfaces/recall-result.interface';

//Depatmental OP flow: head -> managing director(Devision) -> Platform administrator -> Executive
//Divisional OP flow: head -> Platform administrator -> Executive
@Injectable()
export class OPRecallService {
  constructor(private readonly opRecallRepository: OPRecallRepository) {}

  //Person sent document to departmental review and wants to recall it
  //Person sent document to divisional review and wants to recall it
  //User recalls document and it got rejected because it is in review
  async recallDocument(
    documentId: number,
    version: string,
    user: ERole,
  ): Promise<RecallResult> {
    const recall = await this.opRecallRepository.findRecall(
      documentId,
      version,
    );
    if (!recall) {
      throw new BadRequestException('Recall not found');
    }
    if (
      recall.recallFromStage === EOperationalPlanReviewStage.EXECUTIVE_REVIEW
    ) {
      throw new BadRequestException('Cannot recall document in this stage');
    }
    const isRecallAvailable = recall.canBeRecalled;
    const hasPermission = await this.callerHasPermissionToRecall(
      user,
      documentId,
      version,
    );

    if (hasPermission) {
      return {
        isRecalled: isRecallAvailable,
        errorMessage: isRecallAvailable
          ? 'OK'
          : 'Recall operation is not available',
      };
    }
    throw new BadRequestException('Access Denied for this Role');
  }

  //User sends fixed document: isRecalled: false
  async documentSentForReview(
    documentId: number,
    version: string,
    user: ERole,
  ) {
    //set isRecalled: false
    await this.opRecallRepository.updateIsRecalledStatus(
      documentId,
      version,
      false,
    );
  }

  // Reviewer opened document(approve, reject, review buttons pressed) and set document status unavailible to recall(isRecalled: false, startedReview: true)
  async reviewStarted(documentId: number, version: string, stage: string) {
    // set canBeRecalled - false, set recallFromStage - stage
    await this.opRecallRepository.updateIsReviewStatus(
      documentId,
      version,
      stage,
    );
  }

  //Reviewer opened document which is being recalled(isRecalled: true)
  async checkRecallStatus(
    documentId: number,
    version: string,
  ): Promise<RecallResult> {
    const recall = await this.opRecallRepository.findRecall(
      documentId,
      version,
    );
    if (!recall) {
      throw new BadRequestException('Recall not found');
    }
    return {
      isRecalled: recall.isRecalled,
      errorMessage: recall ? 'OK' : 'Document have been already recalled',
    };
  }

  //Document status changed to unblocked when document got to the next stage
  async resetRecallStatus(documentId: number, version: string, user: ERole) {
    // set isRecalled: false, set recallFromStage: '', set canBeRecalled: true, set documentOwnerGroup
    await this.opRecallRepository.resetRecall(documentId, version);
  }

  private async callerHasPermissionToRecall(
    userRole: ERole,
    documentId: number,
    versionId: string,
  ): Promise<boolean> {
    const recall = await this.opRecallRepository.findRecall(
      documentId,
      versionId,
    );
    if (!recall) {
      throw new BadRequestException('Recall not found');
    }

    if (userRole !== recall.documentOwner) {
      throw new BadRequestException(
        'User does not have permission to recall this document',
      );
    }
    return true;
  }
}
