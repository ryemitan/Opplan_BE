import { BadRequestException } from '@nestjs/common';
import { OperationPlanService } from './operation-plan.service';
import { EOperationPlanStatus } from './enums/operation-plan-status.enum';
import { EOperationPlanEntityType } from '../../common/enums/operation-plan.enum';
import { EArchiveReason } from './enums/archive-reason.enum';
import { User } from '../../common/database/models/user.model';
import { OPERATION_PLAN_ERROR_VOCABULARY } from '../../common/error-vocabularies/operation-plan.error.vocabulary';

/**
 * Slim unit tests for `createOpPlanFromCopy`.
 *
 * The service has 50+ constructor deps, but `createOpPlanFromCopy` for a
 * SUBSIDIARY source touches only a handful. We instantiate the service via
 * `Object.create(prototype)` and attach the mocks the method actually calls,
 * avoiding a 50-provider TestingModule that would dwarf the test logic.
 *
 * Test scope: Bug 3 (regression from the April archive feature). Copying an
 * archived OP plan must produce a non-archived copy.
 */
describe('OperationPlanService.createOpPlanFromCopy', () => {
  const TARGET_YEAR = new Date().getFullYear() + 1;

  const buildArchivedSource = () => ({
    _id: 'sourceId',
    entityType: EOperationPlanEntityType.SUBSIDIARY,
    entityId: 1,
    isArchived: true,
    archivedAt: new Date('2025-01-01'),
    archivedByUserId: 99,
    archiveReason: EArchiveReason.MANUAL,
    exemptFromAutoArchive: true,
    status: EOperationPlanStatus.CLEARED,
    year: TARGET_YEAR - 2,
    title: 'Original Title',
    sections: { section1: { title: 'foo' } },
    copies: ['copyOne', 'copyTwo'],
    publishedAt: new Date('2025-06-01'),
    approvalDates: { approvedAt: new Date('2025-07-01') },
    approvedByUser: { id: 42 },
    pdfFilename: 'original.pdf',
    toObject() {
      return {
        _id: this._id,
        entityType: this.entityType,
        entityId: this.entityId,
        isArchived: this.isArchived,
        archivedAt: this.archivedAt,
        archivedByUserId: this.archivedByUserId,
        archiveReason: this.archiveReason,
        exemptFromAutoArchive: this.exemptFromAutoArchive,
        status: this.status,
        year: this.year,
        title: this.title,
        copies: this.copies,
        publishedAt: this.publishedAt,
        approvalDates: this.approvalDates,
        approvedByUser: this.approvedByUser,
        pdfFilename: this.pdfFilename,
      };
    },
  });

  const buildService = (source: ReturnType<typeof buildArchivedSource>) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    const createMock = jest.fn().mockResolvedValue({ _id: 'newId' });
    (service as any).operationPlanRepository = {
      create: createMock,
      getOPYearsByEntity: jest.fn().mockResolvedValue([]),
    };
    (service as any).getOPById = jest
      .fn()
      .mockResolvedValueOnce(source)
      .mockResolvedValueOnce({ _id: 'newId' });
    (service as any).getAllowedOpYears = jest
      .fn()
      .mockReturnValue([TARGET_YEAR]);
    (service as any).getTitleForOP = jest.fn().mockResolvedValue({
      result: 'New Title',
      sectionFourTitle: 'Section 4',
    });
    return { service, createMock };
  };

  it('produces a non-archived copy with all archive fields reset (Bug 3)', async () => {
    const source = buildArchivedSource();
    const { service, createMock } = buildService(source);
    const user = { id: 1 } as User;

    await service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user);

    expect(createMock).toHaveBeenCalledTimes(1);
    const created = createMock.mock.calls[0][0];

    expect(created.isArchived).toBe(false);
    expect(created.archivedAt).toBeNull();
    expect(created.archivedByUserId).toBeNull();
    expect(created.archiveReason).toBeNull();
    expect(created.exemptFromAutoArchive).toBe(false);
  });

  it('clears `copies` and `publishedAt` on the copy', async () => {
    const source = buildArchivedSource();
    const { service, createMock } = buildService(source);
    const user = { id: 1 } as User;

    await service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user);

    const created = createMock.mock.calls[0][0];
    expect(created.copies).toEqual([]);
    expect(created.publishedAt).toBeUndefined();
  });

  it('resets status to DRAFT and applies new year/title (existing behavior preserved)', async () => {
    const source = buildArchivedSource();
    const { service, createMock } = buildService(source);
    const user = { id: 1 } as User;

    await service.createOpPlanFromCopy('sourceId', TARGET_YEAR, user);

    const created = createMock.mock.calls[0][0];
    expect(created.status).toBe(EOperationPlanStatus.DRAFT);
    expect(created.year).toBe(TARGET_YEAR);
    expect(created.title).toBe('New Title');
    expect(created.createdByUser).toBe(user.id);
    expect(created._id).toBeUndefined();
  });
});

describe('OperationPlanService.create — template resolution', () => {
  const YEAR = new Date().getFullYear() + 1;

  const buildService = (publishedTemplate: unknown) => {
    const service = Object.create(
      OperationPlanService.prototype,
    ) as OperationPlanService;
    (service as any).getOpPlanEntity = jest.fn().mockResolvedValue({
      canHasAnOpPlan: true,
      fullName: 'Treasury and Markets',
      shortName: 'TRME',
    });
    (service as any).getAllowedOpYears = jest.fn().mockReturnValue([YEAR]);
    (service as any).checkOPermissions = jest.fn().mockResolvedValue(undefined);
    (service as any).operationPlanRepository = {
      getOPYearsByEntity: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ _id: 'newId' }),
    };
    (service as any).opPlanTemplateRepository = {
      findPublishedByYear: jest.fn().mockResolvedValue(publishedTemplate),
    };
    return service;
  };

  it('throws NO_PUBLISHED_TEMPLATE_FOR_YEAR when no published template exists', async () => {
    const service = buildService(null);
    const user = { id: 1 } as User;

    await expect(
      service.create(
        {
          entityType: EOperationPlanEntityType.DEPARTMENT,
          entityId: 1,
          year: YEAR,
        },
        user,
      ),
    ).rejects.toThrow(
      new BadRequestException(
        OPERATION_PLAN_ERROR_VOCABULARY.NO_PUBLISHED_TEMPLATE_FOR_YEAR,
      ),
    );
  });
});
