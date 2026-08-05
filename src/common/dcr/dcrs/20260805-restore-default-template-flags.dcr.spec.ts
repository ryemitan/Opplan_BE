import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { DCR_20260805_RESTORE_DEFAULT_TEMPLATE_FLAGS } from './20260805-restore-default-template-flags.dcr';

type RepoMock = {
  findByName: jest.Mock;
  updateById: jest.Mock;
  existsPublishedByYear: jest.Mock;
};

const DEFAULT_NAMES = [
  'Standard Template',
  'Template for 2024',
  'Template for 2025',
  'Template for 2026',
];

/** Repo whose findByName returns a doc built per-name by `docFor`. */
const makeRepo = (
  docFor: (name: string) => Record<string, unknown> | null,
  overrides: Partial<RepoMock> = {},
): RepoMock => ({
  findByName: jest.fn((name: string) => Promise.resolve(docFor(name))),
  updateById: jest.fn().mockResolvedValue({}),
  existsPublishedByYear: jest.fn().mockResolvedValue(false),
  ...overrides,
});

const makeApp = (repo: RepoMock): INestApplicationContext => {
  const logger = { log: jest.fn(), error: jest.fn() };
  return {
    get: (token: unknown) => {
      if (token === AppLogger) return logger;
      if (token === OpPlanTemplateRepository) return repo;
      throw new Error(`unexpected token: ${String(token)}`);
    },
  } as unknown as INestApplicationContext;
};

const run = (repo: RepoMock) =>
  DCR_20260805_RESTORE_DEFAULT_TEMPLATE_FLAGS.run(makeApp(repo));

// Unpublished (the wrongly-unpublished state) year template, no flag yet.
const unpublishedYear = (name: string) => ({
  id: `id-${name}`,
  name,
  status: EOpPlanTemplateStatus.UNPUBLISHED,
  year: null,
  isDefault: false,
});

const yearOf = (name: string) => Number(name.replace('Template for ', ''));

describe('DCR 20260805-restore-default-template-flags', () => {
  describe('isDefault stamping', () => {
    it('stamps isDefault on every seeded default template that is not yet flagged', async () => {
      const repo = makeRepo((name) => unpublishedYear(name));

      await run(repo);

      for (const name of DEFAULT_NAMES) {
        expect(repo.updateById).toHaveBeenCalledWith(
          `id-${name}`,
          expect.objectContaining({ isDefault: true }),
        );
      }
    });

    it('skips the isDefault stamp when already flagged', async () => {
      const repo = makeRepo((name) => ({
        ...unpublishedYear(name),
        isDefault: true,
        // keep them Published so restore is also a no-op
        status: EOpPlanTemplateStatus.PUBLISHED,
        year: name === 'Standard Template' ? null : yearOf(name),
      }));

      await run(repo);

      expect(repo.updateById).not.toHaveBeenCalled();
    });

    it('skips a default template that does not exist', async () => {
      const repo = makeRepo((name) =>
        name === 'Standard Template' ? unpublishedYear(name) : null,
      );

      await run(repo);

      // Only the Standard Template gets stamped; the (missing) year templates
      // trigger no update.
      expect(repo.updateById).toHaveBeenCalledTimes(1);
      expect(repo.updateById).toHaveBeenCalledWith(
        'id-Standard Template',
        expect.objectContaining({ isDefault: true }),
      );
    });
  });

  describe('year-template restore', () => {
    it('re-publishes an unpublished year template and restores its year', async () => {
      const repo = makeRepo((name) => unpublishedYear(name));

      await run(repo);

      for (const year of [2024, 2025, 2026]) {
        const name = `Template for ${year}`;
        expect(repo.updateById).toHaveBeenCalledWith(
          `id-${name}`,
          expect.objectContaining({
            status: EOpPlanTemplateStatus.PUBLISHED,
            year,
          }),
        );
      }
    });

    it('does not re-publish when another template already claims the year', async () => {
      const repo = makeRepo((name) => unpublishedYear(name), {
        existsPublishedByYear: jest.fn().mockResolvedValue(true),
      });

      await run(repo);

      // isDefault stamp still applied, but no status/year restore.
      const restoreCalls = repo.updateById.mock.calls.filter(
        ([, patch]) => patch.status === EOpPlanTemplateStatus.PUBLISHED,
      );
      expect(restoreCalls).toHaveLength(0);
    });

    it('is idempotent — a second run makes no changes', async () => {
      // Simulate the already-fixed state: flagged + Published with the year.
      const repo = makeRepo((name) => ({
        ...unpublishedYear(name),
        isDefault: true,
        status: EOpPlanTemplateStatus.PUBLISHED,
        year: name === 'Standard Template' ? null : yearOf(name),
      }));

      await run(repo);

      expect(repo.updateById).not.toHaveBeenCalled();
    });
  });
});
