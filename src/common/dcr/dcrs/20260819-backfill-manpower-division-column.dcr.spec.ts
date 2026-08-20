import { randomUUID } from 'crypto';
import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import {
  backfillPlanSections,
  DCR_20260819_BACKFILL_MANPOWER_DIVISION_COLUMN,
  findDivisionDepartmentColumn,
} from './20260819-backfill-manpower-division-column.dcr';

const SEEDED_NAMES = [
  'Standard Template',
  'Template for 2024',
  'Template for 2025',
  'Template for 2026',
];

/** The six columns the 20260720 migration seeded, in order. */
const SEEDED_LABELS = [
  '{Organization Entity Short Name}',
  'Current Staff {OP Year-1}',
  'Total {OP Year-1}',
  'Required Additional {OP Year}',
  'Total Required Additional {OP Year}',
  'Total {OP Year}',
];

const EXPECTED_LABELS = [
  '{Organization Entity Short Name}',
  'Division/Department',
  'Current Staff {OP Year-1}',
  'Total {OP Year-1}',
  'Required Additional {OP Year}',
  'Total Required Additional {OP Year}',
  'Total {OP Year}',
];

type Column = { uid: string; label: string; mandatory: boolean };

type RepoMock = {
  findByName: jest.Mock;
  findById: jest.Mock;
  updateById: jest.Mock;
};

type ModelMock = {
  find: jest.Mock;
  updateOne: jest.Mock;
};

const columns = (labels: string[]): Column[] =>
  labels.map((label) => ({ uid: `uid-${label}`, label, mandatory: true }));

/** A Manpower Table element as the 20260720 migration left it. */
const manpowerElement = (labels: string[] = SEEDED_LABELS) => ({
  uid: randomUUID(),
  type: ETemplateItemType.MANPOWER_TABLE,
  order: 3,
  label: 'Manpower',
  required: true,
  visibleForSubsidiary: false,
  columns: columns(labels),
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
      order: 5,
      titleFormat: [{ kind: 'text', value: 'Manpower Resources' }],
      visibleForSubsidiary: false,
      items,
    },
  ],
});

/** A plan document with one Manpower-bearing section. */
const planDoc = (
  id: string,
  templateId: string | null,
  labels: string[] | null = SEEDED_LABELS,
) => ({
  _id: id,
  templateId,
  sections: {
    'sec-1': { content: [] },
    'sec-5': {
      manpower: [],
      ...(labels
        ? { manpowerTable: { label: 'Manpower', columns: columns(labels) } }
        : {}),
    },
  },
});

/**
 * `byName` maps a template name to the stored document (or `null` for absent).
 * Anything not listed resolves to `null`, so a test can scope itself to one
 * template without spelling out the other three. `findById` resolves the same
 * documents by their `<name>-id`.
 */
const makeRepo = (byName: Record<string, unknown>): RepoMock => {
  const byId = Object.fromEntries(
    Object.entries(byName).map(([name, doc]) => [`${name}-id`, doc]),
  );

  return {
    findByName: jest.fn((name: string) =>
      Promise.resolve(byName[name] ?? null),
    ),
    findById: jest.fn((id: string) => Promise.resolve(byId[id] ?? null)),
    updateById: jest.fn().mockResolvedValue({}),
  };
};

/** A Mongoose model stub exposing just the `find().lean().cursor()` chain. */
const makeModel = (docs: unknown[] = []): ModelMock => ({
  find: jest.fn(() => ({
    lean: () => ({
      cursor: () => ({
        [Symbol.asyncIterator]: async function* () {
          for (const doc of docs) yield doc;
        },
      }),
    }),
  })),
  updateOne: jest.fn().mockResolvedValue({}),
});

const makeApp = (
  repo: RepoMock,
  models: {
    plans?: ModelMock;
    copies?: ModelMock;
    versions?: ModelMock;
  } = {},
): INestApplicationContext => {
  const logger = { log: jest.fn(), error: jest.fn() };
  const plans = models.plans ?? makeModel();
  const copies = models.copies ?? makeModel();
  const versions = models.versions ?? makeModel();

  return {
    get: (token: unknown) => {
      if (token === AppLogger) return logger;
      if (token === OpPlanTemplateRepository) return repo;
      if (token === OperationPlanRepository) return { model: plans };
      if (token === OperationPlanCopyRepository) return { model: copies };
      if (token === OperationalPlanVersionRepository)
        return { model: versions };
      throw new Error(`unexpected token: ${String(token)}`);
    },
  } as unknown as INestApplicationContext;
};

const run = (
  repo: RepoMock,
  models?: { plans?: ModelMock; copies?: ModelMock; versions?: ModelMock },
) => DCR_20260819_BACKFILL_MANPOWER_DIVISION_COLUMN.run(makeApp(repo, models));

const labelsOf = (cols: Column[]) => cols.map(({ label }) => label);

/** The Manpower `columns` the DCR wrote for `templateName`. */
const writtenColumns = (repo: RepoMock, templateName: string): Column[] => {
  const call = repo.updateById.mock.calls.find(
    ([id]) => id === `${templateName}-id`,
  );
  const sections = call?.[1].sections as {
    items: { type: string; columns?: Column[] }[];
  }[];
  return sections
    .flatMap((section) => section.items)
    .find((item) => item.type === ETemplateItemType.MANPOWER_TABLE)
    ?.columns as Column[];
};

/** The Manpower `columns` the DCR wrote onto a plan section. */
const writtenPlanColumns = (
  model: ModelMock,
  documentId: string,
  sectionKey = 'sec-5',
): Column[] => {
  const call = model.updateOne.mock.calls.find(
    ([filter]) => filter._id === documentId,
  );
  const sections = call?.[1].$set.sections as Record<
    string,
    { manpowerTable?: { columns: Column[] } }
  >;
  return sections[sectionKey].manpowerTable?.columns as Column[];
};

describe('DCR 20260819-backfill-manpower-division-column — templates', () => {
  it('adds the column to every migration-seeded template', async () => {
    const repo = makeRepo(
      Object.fromEntries(
        SEEDED_NAMES.map((name) => [
          name,
          templateDoc(name, [manpowerElement()]),
        ]),
      ),
    );

    await run(repo);

    expect(repo.updateById).toHaveBeenCalledTimes(4);
    SEEDED_NAMES.forEach((name) => {
      expect(writtenColumns(repo, name).map(({ label }) => label)).toEqual(
        EXPECTED_LABELS,
      );
    });
  });

  it('inserts it second and marks it mandatory', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        manpowerElement(),
      ]),
    });

    await run(repo);

    const written = writtenColumns(repo, 'Standard Template');
    expect(written).toHaveLength(7);
    expect(written[1]).toMatchObject({
      label: 'Division/Department',
      mandatory: true,
    });
    expect(written[1].uid).toEqual(expect.any(String));
  });

  it('keeps every other column identity untouched', async () => {
    const doc = templateDoc('Standard Template', [manpowerElement()]);
    const before = [
      ...((doc.sections[1].items[0] as { columns: Column[] }).columns ?? []),
    ].map(({ uid, label }) => ({ uid, label }));

    const repo = makeRepo({ 'Standard Template': doc });
    await run(repo);

    const written = writtenColumns(repo, 'Standard Template');
    expect(
      written
        .filter(({ label }) => label !== 'Division/Department')
        .map(({ uid, label }) => ({ uid, label })),
    ).toEqual(before);
  });

  it('preserves admin-added columns after the predefined ones', async () => {
    const element = manpowerElement();
    element.columns.push({
      uid: 'custom-1',
      label: 'Notes',
      mandatory: false,
    });

    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [element]),
    });

    await run(repo);

    expect(labelsOf(writtenColumns(repo, 'Standard Template'))).toEqual([
      ...EXPECTED_LABELS,
      'Notes',
    ]);
  });

  it('is a no-op when the column is already there (re-run safe)', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        manpowerElement(EXPECTED_LABELS),
      ]),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('matches the existing column on a padded label', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        manpowerElement([SEEDED_LABELS[0], ' Division/Department ']),
      ]),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('skips a template with no Manpower Table element', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        {
          uid: randomUUID(),
          type: ETemplateItemType.SUBSECTION,
          order: 1,
          predefinedText: [],
        },
      ]),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('skips a template that is not there', async () => {
    const repo = makeRepo({});

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('leaves admin-authored templates alone', async () => {
    const repo = makeRepo({
      'PA custom template': templateDoc('PA custom template', [
        manpowerElement(),
      ]),
    });

    await run(repo);

    expect(repo.findByName).not.toHaveBeenCalledWith('PA custom template');
    expect(repo.updateById).not.toHaveBeenCalled();
  });
});

describe('DCR 20260819-backfill-manpower-division-column — plans', () => {
  /**
   * The template pass runs first and its write goes through `updateById`, not
   * back into the stored document, so `findById` has to hand the plan pass a
   * template that already carries the column — which is what it sees live.
   */
  const backfilledTemplate = () =>
    templateDoc('Standard Template', [manpowerElement(EXPECTED_LABELS)]);

  it('backfills plans, copies and version snapshots alike', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([planDoc('plan-1', 'Standard Template-id')]);
    const copies = makeModel([planDoc('copy-1', 'Standard Template-id')]);
    const versions = makeModel([planDoc('version-1', 'Standard Template-id')]);

    await run(repo, { plans, copies, versions });

    expect(labelsOf(writtenPlanColumns(plans, 'plan-1'))).toEqual(
      EXPECTED_LABELS,
    );
    expect(labelsOf(writtenPlanColumns(copies, 'copy-1'))).toEqual(
      EXPECTED_LABELS,
    );
    expect(labelsOf(writtenPlanColumns(versions, 'version-1'))).toEqual(
      EXPECTED_LABELS,
    );
  });

  it("copies the template column's uid so both sides agree on it", async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([planDoc('plan-1', 'Standard Template-id')]);

    await run(repo, { plans });

    expect(writtenPlanColumns(plans, 'plan-1')[1]).toEqual({
      uid: 'uid-Division/Department',
      label: 'Division/Department',
      mandatory: true,
    });
  });

  it('leaves sections without a Manpower table alone', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([planDoc('plan-1', 'Standard Template-id')]);

    await run(repo, { plans });

    const call = plans.updateOne.mock.calls[0];
    expect(call[1].$set.sections['sec-1']).toEqual({ content: [] });
  });

  it('skips a plan whose sections carry no stored columns at all', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([planDoc('plan-1', 'Standard Template-id', null)]);

    await run(repo, { plans });

    expect(plans.updateOne).not.toHaveBeenCalled();
  });

  it('is a no-op on a plan materialized after the fix (re-run safe)', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([
      planDoc('plan-1', 'Standard Template-id', EXPECTED_LABELS),
    ]);

    await run(repo, { plans });

    expect(plans.updateOne).not.toHaveBeenCalled();
  });

  it('leaves a plan whose template has no such column alone', async () => {
    const repo = makeRepo({
      'PA custom template': templateDoc('PA custom template', [
        manpowerElement(),
      ]),
    });
    const plans = makeModel([planDoc('plan-1', 'PA custom template-id')]);

    await run(repo, { plans });

    expect(plans.updateOne).not.toHaveBeenCalled();
  });

  it('skips a plan whose template is gone', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([planDoc('plan-1', 'deleted-template-id')]);

    await run(repo, { plans });

    expect(plans.updateOne).not.toHaveBeenCalled();
  });

  it('reads each template once however many plans reference it', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([
      planDoc('plan-1', 'Standard Template-id'),
      planDoc('plan-2', 'Standard Template-id'),
      planDoc('plan-3', 'Standard Template-id'),
    ]);

    await run(repo, { plans });

    expect(repo.findById).toHaveBeenCalledTimes(1);
    expect(plans.updateOne).toHaveBeenCalledTimes(3);
  });

  it('queries only template-driven documents', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel();

    await run(repo, { plans });

    expect(plans.find).toHaveBeenCalledWith({ templateId: { $ne: null } });
  });

  it('fails loudly when a document cannot be written', async () => {
    const repo = makeRepo({ 'Standard Template': backfilledTemplate() });
    const plans = makeModel([planDoc('plan-1', 'Standard Template-id')]);
    plans.updateOne.mockRejectedValue(new Error('write concern'));

    await expect(run(repo, { plans })).rejects.toThrow(
      /failed for 1 document\(s\)/,
    );
  });
});

describe('findDivisionDepartmentColumn', () => {
  it('returns the column with the index it holds', () => {
    const { sections } = templateDoc('Standard Template', [
      manpowerElement(EXPECTED_LABELS),
    ]);

    expect(findDivisionDepartmentColumn(sections)).toEqual({
      index: 1,
      column: {
        uid: 'uid-Division/Department',
        label: 'Division/Department',
        mandatory: true,
      },
    });
  });

  it('is null when the element has no such column', () => {
    const { sections } = templateDoc('Standard Template', [manpowerElement()]);

    expect(findDivisionDepartmentColumn(sections)).toBeNull();
  });

  it('is null when the template has no Manpower element', () => {
    const { sections } = templateDoc('Standard Template', []);

    expect(findDivisionDepartmentColumn(sections)).toBeNull();
  });
});

describe('backfillPlanSections', () => {
  const templateColumn = {
    column: { uid: 'cd', label: 'Division/Department', mandatory: true },
    index: 1,
  };

  it('clamps the insert index to what the plan actually stores', () => {
    const sections = {
      'sec-5': { manpowerTable: { columns: [] } },
    };

    expect(backfillPlanSections(sections, templateColumn)).toBe(1);
    expect(sections['sec-5'].manpowerTable.columns).toEqual([
      templateColumn.column,
    ]);
  });

  it('counts every Manpower-bearing section it changed', () => {
    const sections = {
      'sec-5': { manpowerTable: { columns: columns(SEEDED_LABELS) } },
      'sec-6': { manpowerTable: { columns: columns(SEEDED_LABELS) } },
      'sec-7': { manpowerTable: { columns: columns(EXPECTED_LABELS) } },
    };

    expect(backfillPlanSections(sections, templateColumn)).toBe(2);
  });

  it("keeps the plan's own admin-added columns after the predefined ones", () => {
    const sections = {
      'sec-5': {
        manpowerTable: {
          columns: [
            ...columns(SEEDED_LABELS),
            { uid: 'custom', label: 'Notes', mandatory: false },
          ],
        },
      },
    };

    backfillPlanSections(sections, templateColumn);

    expect(
      sections['sec-5'].manpowerTable.columns.map(({ label }) => label),
    ).toEqual([...EXPECTED_LABELS, 'Notes']);
  });
});
