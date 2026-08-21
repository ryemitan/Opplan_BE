import { randomUUID } from 'crypto';
import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { WorkProgramService } from '@modules/work-program/work-program.service';
import { DCR_20260819_BACKFILL_TEMPLATE_WORK_PROGRAMME_PILLARS } from './20260819-backfill-template-work-programme-pillars.dcr';

const WORK_PROGRAMME_NAMES = [
  'Pillar 1: Promote Intra-Africa trade and AfCFTA implementation',
  'Pillar 2: Facilitate Industrialization and Export Development in Africa',
  'Pillar 3: Strengthen Leadership in Global Trade Banking in Africa',
  'Pillar 4: Improve Financial Sustainability',
  'Objective 5: Improve Stakeholder Satisfaction',
];

const SEEDED_NAMES = [
  'Standard Template',
  'Template for 2024',
  'Template for 2025',
  'Template for 2026',
];

type RepoMock = {
  findByName: jest.Mock;
  updateById: jest.Mock;
};

/** A Work Programmes element as the 20260720 migration left it: label, no pillars. */
const workProgrammesElement = (pillars?: unknown[]) => ({
  uid: randomUUID(),
  type: ETemplateItemType.WORK_PROGRAMMES,
  order: 1,
  label: 'KEY STRATEGIC INITIATIVES : TIER 1',
  visibleForSubsidiary: true,
  ...(pillars ? { pillars } : {}),
});

/** The seeded blueprint, reduced to the two sections this DCR cares about. */
const templateDoc = (name: string, items: unknown[]) => ({
  id: `${name}-id`,
  name,
  sections: [
    {
      uid: randomUUID(),
      order: 1,
      titleFormat: [{ kind: 'text', value: 'Overview' }],
      visibleForSubsidiary: false,
      items: [
        {
          uid: randomUUID(),
          type: ETemplateItemType.TEXT_AREA,
          order: 1,
          label: 'Description',
        },
      ],
    },
    {
      uid: randomUUID(),
      order: 2,
      titleFormat: [{ kind: 'text', value: 'Work Programmes' }],
      visibleForSubsidiary: true,
      items,
    },
  ],
});

/**
 * `byName` maps a template name to the stored document (or `null` for absent).
 * Anything not listed resolves to `null`, so a test can scope itself to one
 * template without spelling out the other three.
 */
const makeRepo = (byName: Record<string, unknown>): RepoMock => ({
  findByName: jest.fn((name: string) => Promise.resolve(byName[name] ?? null)),
  updateById: jest.fn().mockResolvedValue({}),
});

const makeApp = (
  repo: RepoMock,
  names: string[] = WORK_PROGRAMME_NAMES,
): INestApplicationContext => {
  const logger = { log: jest.fn(), error: jest.fn() };
  const workProgramService = {
    findMany: jest.fn().mockResolvedValue(names.map((name) => ({ name }))),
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

const run = (repo: RepoMock, names?: string[]) =>
  DCR_20260819_BACKFILL_TEMPLATE_WORK_PROGRAMME_PILLARS.run(
    makeApp(repo, names),
  );

/** The `pillars` the DCR wrote for `templateName`. */
const writtenPillars = (repo: RepoMock, templateName: string) => {
  const call = repo.updateById.mock.calls.find(
    ([id]) => id === `${templateName}-id`,
  );
  const sections = call?.[1].sections as { items: { pillars?: unknown[] }[] }[];
  return sections
    .flatMap((section) => section.items)
    .find((item) => item.pillars)?.pillars as {
    name: string;
    order: number;
    tables: { label: unknown[]; columns: { label: string }[] }[];
    assignedEntities: unknown[];
  }[];
};

describe('DCR 20260819-backfill-template-work-programme-pillars', () => {
  it('seeds the pillars on every migration-seeded template', async () => {
    const repo = makeRepo(
      Object.fromEntries(
        SEEDED_NAMES.map((name) => [
          name,
          templateDoc(name, [workProgrammesElement()]),
        ]),
      ),
    );

    await run(repo);

    expect(repo.updateById).toHaveBeenCalledTimes(4);
    for (const name of SEEDED_NAMES) {
      expect(writtenPillars(repo, name).map((pillar) => pillar.name)).toEqual(
        WORK_PROGRAMME_NAMES,
      );
    }
  });

  it('gives each pillar the legacy tables, with Pillar 4 carrying three', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        workProgrammesElement(),
      ]),
    });

    await run(repo);

    const pillars = writtenPillars(repo, 'Standard Template');
    expect(pillars.map((pillar) => pillar.tables.length)).toEqual([
      2, 2, 2, 3, 2,
    ]);
    expect(pillars[0].tables[0].columns.map((column) => column.label)).toEqual([
      'Strategic Initiative OR Activity to be implemented',
      'Detailed description and background to the initiative',
      'Specific activities involved',
      'Measurable targets',
      'Timeline for achievement within the year',
    ]);
    expect(pillars[3].tables[1].label).toEqual([
      { kind: 'text', value: 'Funding Strategies for the year (TRMA)' },
    ]);
    expect(
      pillars.every((pillar) => pillar.assignedEntities.length === 0),
    ).toBe(true);
  });

  it('preserves every other identity in the template', async () => {
    const template = templateDoc('Standard Template', [
      workProgrammesElement(),
    ]);
    const before = JSON.parse(JSON.stringify(template.sections));
    const repo = makeRepo({ 'Standard Template': template });

    await run(repo);

    const written = repo.updateById.mock.calls[0][1].sections;
    // Only `pillars` is added — section/item uids, orders, labels and the
    // untouched Overview section come through byte-identical.
    expect(written[0]).toEqual(before[0]);
    expect(written[1].uid).toBe(before[1].uid);
    expect(written[1].items[0].uid).toBe(before[1].items[0].uid);
    expect(written[1].items[0].label).toBe(before[1].items[0].label);
  });

  it('leaves a template whose element already carries pillars untouched', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        workProgrammesElement([{ uid: 'admin-pillar', order: 1, tables: [] }]),
      ]),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('skips a template with no Work Programmes element', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', []),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('skips a template that does not exist', async () => {
    const repo = makeRepo({});

    await run(repo);

    expect(repo.findByName).toHaveBeenCalledTimes(4);
    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('writes nothing when there are no work programmes to seed from', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        workProgrammesElement(),
      ]),
    });

    await run(repo, []);

    // An element with an empty pillar list is exactly the reported defect —
    // better to leave the template as-is and log than to rewrite it with [].
    expect(repo.findByName).not.toHaveBeenCalled();
    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('is a no-op on a re-run', async () => {
    const template = templateDoc('Standard Template', [
      workProgrammesElement(),
    ]);
    const repo = makeRepo({ 'Standard Template': template });

    await run(repo);
    expect(repo.updateById).toHaveBeenCalledTimes(1);

    // The in-place mutation left the stored document carrying pillars, which is
    // what a second run reads back.
    await run(repo);
    expect(repo.updateById).toHaveBeenCalledTimes(1);
  });
});
