import { randomUUID } from 'crypto';
import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { buildDefaultTemplateStructure } from '@modules/op-plan-template/utils/default-template-structure.util';
import { WorkProgramService } from '@modules/work-program/work-program.service';
import { DCR_20260810_RESTORE_STANDARD_TEMPLATE_STRUCTURE } from './20260810-restore-standard-template-structure.dcr';

type RepoMock = {
  findByName: jest.Mock;
  updateById: jest.Mock;
};

const makeRepo = (template: Record<string, unknown> | null): RepoMock => ({
  findByName: jest.fn().mockResolvedValue(template),
  updateById: jest.fn().mockResolvedValue({}),
});

/** The pillar names the Work Programmes element is seeded from (AOP-7079). */
const WORK_PROGRAMME_NAMES = [
  'Pillar 1',
  'Pillar 2',
  'Pillar 3',
  'Pillar 4',
  'Objective 5',
];

const makeApp = (repo: RepoMock): INestApplicationContext => {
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
      throw new Error(`unexpected token: ${String(token)}`);
    },
  } as unknown as INestApplicationContext;
};

const run = (repo: RepoMock) =>
  DCR_20260810_RESTORE_STANDARD_TEMPLATE_STRUCTURE.run(makeApp(repo));

/** The Standard Template document as seeded — Unpublished, `year: null`. */
const standardTemplate = (
  sections: unknown[],
  status = EOpPlanTemplateStatus.UNPUBLISHED,
) => ({
  id: 'standard-template-id',
  name: 'Standard Template',
  status,
  year: null,
  isDefault: true,
  opPlanTitleFormat: null,
  sections,
});

/**
 * The reported TEST state (AOP-6913): one hand-added section with no elements,
 * created through `POST /:id/sections` while the template was still empty.
 */
const newSectionOnly = () => [
  {
    uid: randomUUID(),
    titleFormat: [],
    order: 1,
    visibleForSubsidiary: false,
    items: [],
  },
];

describe('DCR 20260810-restore-standard-template-structure', () => {
  it('restores the default structure when the stored sections are a bare placeholder', async () => {
    const repo = makeRepo(standardTemplate(newSectionOnly()));

    await run(repo);

    expect(repo.updateById).toHaveBeenCalledTimes(1);
    const [id, patch] = repo.updateById.mock.calls[0];
    expect(id).toBe('standard-template-id');
    expect(patch.sections).toHaveLength(7);
    expect(patch.sections.map((s: { order: number }) => s.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(patch.opPlanTitleFormat).toEqual(
      buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES).opPlanTitleFormat,
    );
  });

  it('restores when the stored sections are empty (the 20260720 backfill case)', async () => {
    const repo = makeRepo(standardTemplate([]));

    await run(repo);

    expect(repo.updateById).toHaveBeenCalledTimes(1);
    expect(repo.updateById.mock.calls[0][1].sections).toHaveLength(7);
  });

  it('restores a placeholder holding only generic content elements', async () => {
    // Subsection/Text Area alone are not evidence the default structure was
    // ever applied — a hand-made section can hold them.
    const repo = makeRepo(
      standardTemplate([
        {
          uid: randomUUID(),
          titleFormat: [],
          order: 1,
          visibleForSubsidiary: false,
          items: [
            {
              uid: randomUUID(),
              type: ETemplateItemType.SUBSECTION,
              order: 1,
              required: false,
              visibleForSubsidiary: false,
              predefinedText: [],
            },
            {
              uid: randomUUID(),
              type: ETemplateItemType.TEXT_AREA,
              order: 2,
              required: false,
              visibleForSubsidiary: false,
              label: 'Description',
              predefinedText: [],
            },
          ],
        },
      ]),
    );

    await run(repo);

    expect(repo.updateById).toHaveBeenCalledTimes(1);
    expect(repo.updateById.mock.calls[0][1].sections).toHaveLength(7);
  });

  it('leaves a partially populated template untouched rather than destroying content', async () => {
    // An admin legitimately removed the optional Risks & Mitigants table from an
    // otherwise-migrated template — an overwrite here would be data loss.
    const complete =
      buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES).sections;
    const withoutRisks = complete.map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => item.type !== ETemplateItemType.RISKS_MITIGANTS_TABLE,
      ),
    }));
    const repo = makeRepo(standardTemplate(withoutRisks));

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('leaves a hand-built partial structure untouched', async () => {
    // Only a Budget element — real content, but not the default structure.
    const repo = makeRepo(
      standardTemplate([
        {
          uid: randomUUID(),
          titleFormat: [{ kind: 'text', value: 'Budget' }],
          order: 1,
          visibleForSubsidiary: false,
          items: [
            {
              uid: randomUUID(),
              type: ETemplateItemType.BUDGET,
              order: 1,
              required: true,
              visibleForSubsidiary: false,
              categories: [],
            },
          ],
        },
      ]),
    );

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('stamps fresh uids on the restored sections and items', async () => {
    const repo = makeRepo(standardTemplate(newSectionOnly()));

    await run(repo);

    const sections = repo.updateById.mock.calls[0][1].sections as {
      uid: string;
      items: { uid: string }[];
    }[];
    const uids = [
      ...sections.map((s) => s.uid),
      ...sections.flatMap((s) => s.items.map((i) => i.uid)),
    ];
    expect(uids.every((uid) => typeof uid === 'string' && uid.length > 0)).toBe(
      true,
    );
    expect(new Set(uids).size).toBe(uids.length);
  });

  it('leaves a structurally complete Standard Template untouched', async () => {
    const repo = makeRepo(
      standardTemplate(
        buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES).sections,
      ),
    );

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('is idempotent — a second run over the restored document makes no changes', async () => {
    const first = makeRepo(standardTemplate(newSectionOnly()));
    await run(first);

    const restored = first.updateById.mock.calls[0][1].sections as unknown[];
    const second = makeRepo(standardTemplate(restored));
    await run(second);

    expect(second.updateById).not.toHaveBeenCalled();
  });

  it('skips when the Standard Template does not exist', async () => {
    const repo = makeRepo(null);

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('skips a Published Standard Template', async () => {
    const repo = makeRepo(
      standardTemplate(newSectionOnly(), EOpPlanTemplateStatus.PUBLISHED),
    );

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('rethrows a repository failure so the runner marks the DCR as failed', async () => {
    const repo = makeRepo(standardTemplate(newSectionOnly()));
    repo.updateById.mockRejectedValue(new Error('mongo down'));

    await expect(run(repo)).rejects.toThrow('mongo down');
  });
});
