import { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { WorkProgramService } from '@modules/work-program/work-program.service';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';
import { OperationalPlanVersion } from '@common/database/schemas/operation-plan-version.schema';
import { DCR_20260720_DEFAULT_TEMPLATE_MIGRATION } from './20260720-default-template-migration.dcr';

type RepoMock = {
  findByName: jest.Mock;
  create: jest.Mock;
  updateById: jest.Mock;
  existsPublishedByYear: jest.Mock;
  existsByName: jest.Mock;
};

type ModelMock = { updateMany: jest.Mock };
type Models = { op: ModelMock; copy: ModelMock; version: ModelMock };

const makeRepo = (overrides: Partial<RepoMock> = {}): RepoMock => ({
  findByName: jest.fn().mockResolvedValue(null),
  create: jest.fn().mockResolvedValue({}),
  updateById: jest.fn().mockResolvedValue({}),
  existsPublishedByYear: jest.fn().mockResolvedValue(false),
  existsByName: jest.fn().mockResolvedValue(false),
  ...overrides,
});

const makeModel = (): ModelMock => ({
  updateMany: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
});

const makeModels = (): Models => ({
  op: makeModel(),
  copy: makeModel(),
  version: makeModel(),
});

/** The organizational work programmes the Work Programmes pillars are seeded from. */
const WORK_PROGRAMME_NAMES = ['Pillar 1', 'Pillar 2', 'Pillar 3', 'Pillar 4'];

const makeApp = (
  repo: RepoMock,
  models: Models = makeModels(),
): INestApplicationContext => {
  const logger = { log: jest.fn(), error: jest.fn() };
  const workProgramService = {
    findMany: jest
      .fn()
      .mockResolvedValue(WORK_PROGRAMME_NAMES.map((name) => ({ name }))),
  };
  return {
    get: (token: unknown) => {
      if (token === AppLogger) return logger;
      if (token === OpPlanTemplateRepository) return repo;
      if (token === WorkProgramService) return workProgramService;
      if (token === getModelToken(OperationPlan.name)) return models.op;
      if (token === getModelToken(OperationPlanCopy.name)) return models.copy;
      if (token === getModelToken(OperationalPlanVersion.name)) {
        return models.version;
      }
      throw new Error(`unexpected token: ${String(token)}`);
    },
  } as unknown as INestApplicationContext;
};

const run = (repo: RepoMock, models: Models = makeModels()) =>
  DCR_20260720_DEFAULT_TEMPLATE_MIGRATION.run(makeApp(repo, models));

// A populated Standard Template so the seeding branch is a no-op — used by the
// tests that focus on the year templates / the legacyOpPlan backfill.
const populatedStandard = () =>
  jest.fn().mockResolvedValue({ id: 'std-id', sections: [{ uid: 'x' }] });

describe('DCR 20260720-default-template-migration', () => {
  describe('template seeding', () => {
    it('backfills the Standard Template when its sections are empty', async () => {
      const repo = makeRepo({
        findByName: jest.fn().mockResolvedValue({ id: 'std-id', sections: [] }),
        existsPublishedByYear: jest.fn().mockResolvedValue(true),
      });

      await run(repo);

      expect(repo.updateById).toHaveBeenCalledTimes(1);
      const [id, payload] = repo.updateById.mock.calls[0];
      expect(id).toBe('std-id');
      expect(payload.sections).toHaveLength(7);
      expect(payload.opPlanTitleFormat.length).toBeGreaterThan(0);
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('creates the Standard Template when it does not exist', async () => {
      const repo = makeRepo({
        findByName: jest.fn().mockResolvedValue(null),
        existsPublishedByYear: jest.fn().mockResolvedValue(true),
      });

      await run(repo);

      expect(repo.updateById).not.toHaveBeenCalled();
      expect(repo.create).toHaveBeenCalledTimes(1);
      const [payload] = repo.create.mock.calls[0];
      expect(payload).toMatchObject({
        name: 'Standard Template',
        status: EOpPlanTemplateStatus.UNPUBLISHED,
        year: null,
      });
      expect(payload.sections).toHaveLength(7);
    });

    it('leaves an already-populated Standard Template untouched', async () => {
      const repo = makeRepo({
        findByName: populatedStandard(),
        existsPublishedByYear: jest.fn().mockResolvedValue(true),
      });

      await run(repo);

      expect(repo.updateById).not.toHaveBeenCalled();
      expect(repo.create).not.toHaveBeenCalled();
    });

    it('creates published templates for 2024, 2025 and 2026', async () => {
      const repo = makeRepo({ findByName: populatedStandard() });

      await run(repo);

      expect(repo.create).toHaveBeenCalledTimes(3);
      const created = repo.create.mock.calls.map(([arg]) => arg);
      expect(created.map((c) => c.name)).toEqual([
        'Template for 2024',
        'Template for 2025',
        'Template for 2026',
      ]);
      expect(created.map((c) => c.year)).toEqual([2024, 2025, 2026]);
      expect(
        created.every((c) => c.status === EOpPlanTemplateStatus.PUBLISHED),
      ).toBe(true);
      expect(created.every((c) => c.sections.length === 7)).toBe(true);
    });

    it('skips a year whose published template already exists', async () => {
      const repo = makeRepo({
        findByName: populatedStandard(),
        existsPublishedByYear: jest
          .fn()
          .mockImplementation((year: number) => Promise.resolve(year === 2024)),
      });

      await run(repo);

      const createdYears = repo.create.mock.calls.map(([arg]) => arg.year);
      expect(createdYears).toEqual([2025, 2026]);
    });

    it('skips a year whose name is already taken by an unpublished template', async () => {
      const repo = makeRepo({
        findByName: populatedStandard(),
        existsPublishedByYear: jest.fn().mockResolvedValue(false),
        existsByName: jest
          .fn()
          .mockImplementation((name: string) =>
            Promise.resolve(name === 'Template for 2025'),
          ),
      });

      await run(repo);

      const createdYears = repo.create.mock.calls.map(([arg]) => arg.year);
      expect(createdYears).toEqual([2024, 2026]);
    });
  });

  describe('legacyOpPlan backfill', () => {
    it('sets legacyOpPlan=true for documents without a templateId', async () => {
      const models = makeModels();
      await run(makeRepo({ findByName: populatedStandard() }), models);

      expect(models.op.updateMany).toHaveBeenCalledWith(
        { legacyOpPlan: { $exists: false }, templateId: null },
        { $set: { legacyOpPlan: true } },
      );
    });

    it('sets legacyOpPlan=false for template-based documents', async () => {
      const models = makeModels();
      await run(makeRepo({ findByName: populatedStandard() }), models);

      expect(models.op.updateMany).toHaveBeenCalledWith(
        { legacyOpPlan: { $exists: false }, templateId: { $ne: null } },
        { $set: { legacyOpPlan: false } },
      );
    });

    it('backfills all three OP collections (main + copy + version)', async () => {
      const models = makeModels();
      await run(makeRepo({ findByName: populatedStandard() }), models);

      // Two updateMany calls (legacy + template-based) per collection.
      expect(models.op.updateMany).toHaveBeenCalledTimes(2);
      expect(models.copy.updateMany).toHaveBeenCalledTimes(2);
      expect(models.version.updateMany).toHaveBeenCalledTimes(2);
    });
  });
});
