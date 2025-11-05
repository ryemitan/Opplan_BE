import { AppModule } from '@modules/app.module';
import { NestFactory } from '@nestjs/core';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import { Sequelize } from 'sequelize-typescript';
import { EOperationalPlanReviewStage } from '@modules/operational-plan-review/enums/operational-plan-review-stage.enum';
import { AppLogger } from '@modules/app-logger/app-logger.service';

// manual run: npx ts-node -r tsconfig-paths/register scripts/dcr/20251104-data-update.ts
async function run() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(AppLogger);
  const sequelize = app.get(Sequelize);
  const transaction = await sequelize.transaction();

  try {
    logger.log('DCR', 'Running script: data-update-20251104.ts');
    const operationPlanService = app.get(OperationPlanService);
    const documents = await operationPlanService.findAllForDCR();

    logger.log('DCR', `Found documents: ${documents.length}`);

    const operationalPlanReviewRepository = app.get(
      OperationalPlanReviewRepository,
    );
    const reviews = await operationalPlanReviewRepository.findAll(transaction);
    const updated: string[] = [];
    const created: string[] = [];
    const failed: string[] = [];

    logger.log('DCR', 'Updating document reviews.');
    for (const doc of documents) {
      const documentId =
        typeof doc._id === 'string' ? doc._id : doc._id.toString();
      const status = doc.status;
      const requesterId = doc.createdByUser || doc.changedByUser;
      const docReviews = reviews.filter((r) => r.documentId === documentId);

      if (docReviews.length === 0 && status === EOperationPlanStatus.DRAFT) {
        continue;
      }

      switch (status) {
        case EOperationPlanStatus.DRAFT: {
          // 1. Cleanup reviews
          await operationalPlanReviewRepository.bulkDeleteByDocumentId(
            documentId,
            [
              EOperationalPlanReviewStage.DEPARTMENT_REVIEW,
              EOperationalPlanReviewStage.DIVISION_REVIEW,
              EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
              EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
            ],
            transaction,
          );
          break;
        }

        case EOperationPlanStatus.DEPARTMENT_REVIEW: {
          const r = docReviews.find(
            (r) =>
              r.reviewStage === EOperationalPlanReviewStage.DEPARTMENT_REVIEW,
          );
          // 1. Cleanup reviews
          await operationalPlanReviewRepository.bulkDeleteByDocumentId(
            documentId,
            [
              EOperationalPlanReviewStage.DIVISION_REVIEW,
              EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
              EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
            ],
            transaction,
          );

          // 2. Set status
          if (!r) {
            if (!requesterId) {
              failed.push(documentId);
              logger.warn(
                'DCR',
                `Document ${documentId} skipped: requesterId is missing.`,
              );
              break;
            }
            await operationalPlanReviewRepository.create({
              documentId,
              reviewStage: EOperationalPlanReviewStage.DEPARTMENT_REVIEW,
              requesterId,
              status: EOperationalPlanReviewStatus.PENDING,
            });
            created.push(documentId);
          } else if (r?.status !== EOperationalPlanReviewStatus.PENDING) {
            await operationalPlanReviewRepository.update(
              { status: EOperationalPlanReviewStatus.PENDING },
              { where: { id: r.id }, transaction },
            );
            updated.push(documentId);
          }
          break;
        }

        case EOperationPlanStatus.DIVISION_REVIEW: {
          const r = docReviews.find(
            (r) =>
              r.reviewStage === EOperationalPlanReviewStage.DIVISION_REVIEW,
          );
          // 1. Cleanup reviews
          await operationalPlanReviewRepository.bulkDeleteByDocumentId(
            documentId,
            [
              EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
              EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
            ],
            transaction,
          );

          // 2. Set status
          if (!r) {
            if (!requesterId) {
              failed.push(documentId);
              logger.warn(
                'DCR',
                `Document ${documentId} skipped: requesterId is missing.`,
              );
              break;
            }
            await operationalPlanReviewRepository.create({
              documentId,
              reviewStage: EOperationalPlanReviewStage.DIVISION_REVIEW,
              requesterId,
              status: EOperationalPlanReviewStatus.PENDING,
            });
            created.push(documentId);
          } else if (r?.status !== EOperationalPlanReviewStatus.PENDING) {
            await operationalPlanReviewRepository.update(
              { status: EOperationalPlanReviewStatus.PENDING },
              { where: { id: r.id }, transaction },
            );
            updated.push(documentId);
          }
          break;
        }

        case EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW: {
          const r = docReviews.find(
            (r) =>
              r.reviewStage ===
              EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
          );
          // 1. Cleanup reviews
          await operationalPlanReviewRepository.bulkDeleteByDocumentId(
            documentId,
            [EOperationalPlanReviewStage.EXECUTIVE_REVIEW],
            transaction,
          );
          // 2. Set status
          if (!r) {
            if (!requesterId) {
              failed.push(documentId);
              logger.warn(
                'DCR',
                `Document ${documentId} skipped: requesterId is missing.`,
              );
              break;
            }
            await operationalPlanReviewRepository.create({
              documentId,
              reviewStage:
                EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
              requesterId,
              status: EOperationalPlanReviewStatus.PENDING,
            });
            created.push(documentId);
          } else if (r.status !== EOperationalPlanReviewStatus.PENDING) {
            await operationalPlanReviewRepository.update(
              { status: EOperationalPlanReviewStatus.PENDING },
              { where: { id: r.id }, transaction },
            );
            updated.push(documentId);
          }
          break;
        }

        case EOperationPlanStatus.EXECUTIVE_REVIEW: {
          const r = docReviews.find(
            (r) =>
              r.reviewStage === EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
          );
          // 2. Set status
          if (!r) {
            if (!requesterId) {
              failed.push(documentId);
              logger.warn(
                'DCR',
                `Document ${documentId} skipped: requesterId is missing.`,
              );
              break;
            }
            await operationalPlanReviewRepository.create({
              documentId,
              reviewStage: EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
              requesterId,
              status: EOperationalPlanReviewStatus.PENDING,
            });
            created.push(documentId);
          } else if (r.status !== EOperationalPlanReviewStatus.PENDING) {
            await operationalPlanReviewRepository.update(
              { status: EOperationalPlanReviewStatus.PENDING },
              { where: { id: r.id }, transaction },
            );
            updated.push(documentId);
          }
          break;
        }

        default: {
          continue;
        }
      }
    }

    logger.log('DCR', 'DCR data correction results:');
    logger.log('DCR', `Updated doc reviews count: ${updated.length || 0}`);
    logger.log('DCR', `Created doc reviews count: ${created.length || 0}`);
    logger.log('DCR', `Failed doc reviews count: ${failed.length || 0}`);
    await transaction.commit();
  } catch (error) {
    logger.error(
      'Error while running DCR data correction script: data-update-20251104.ts',
    );
    logger.error(error);
    await transaction.rollback();
    process.exitCode = 1;
  } finally {
    logger.log('DCR', 'Done. Closing application context.');
    await app.close();
  }
}

run();
