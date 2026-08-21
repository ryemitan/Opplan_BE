import { randomUUID } from 'crypto';
import { INestApplicationContext } from '@nestjs/common';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { buildDefaultTemplateBudget } from '@modules/op-plan-template/utils/default-template-budget.util';
import { buildLegacyTemplateBudget } from '@modules/op-plan-template/utils/legacy-template-budget.util';
import {
  DCR_20260820_RESTORE_TEMPLATE_LEGACY_BUDGET,
  hasLegacyBudgetStructure,
} from './20260820-restore-template-legacy-budget.dcr';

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

type Category = {
  uid: string;
  kind: EBudgetCategoryKind;
  label: string;
  order: number;
  fields: { uid: string; label: string; order: number }[];
  groups: { uid: string; label: string; order: number; fields: unknown[] }[];
};

/** A Budget element as the 20260720 migration left it: the twelve-group default. */
const budgetElement = (categories: unknown = buildDefaultTemplateBudget()) => ({
  uid: 'budget-uid',
  type: ETemplateItemType.BUDGET,
  order: 1,
  label: 'Budget',
  required: true,
  visibleForSubsidiary: false,
  categories,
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
      order: 6,
      titleFormat: [{ kind: 'text', value: 'Budget' }],
      visibleForSubsidiary: false,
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
  DCR_20260820_RESTORE_TEMPLATE_LEGACY_BUDGET.run(makeApp(repo));

/** The Budget element the DCR wrote for `templateName`. */
const writtenBudget = (repo: RepoMock, templateName: string) => {
  const call = repo.updateById.mock.calls.find(
    ([id]) => id === `${templateName}-id`,
  );
  const sections = call?.[1].sections as { items: { type: string }[] }[];
  return sections
    .flatMap((section) => section.items)
    .find((item) => item.type === ETemplateItemType.BUDGET) as unknown as {
    uid: string;
    label: string;
    required: boolean;
    categories: Category[];
  };
};

describe('DCR 20260820-restore-template-legacy-budget', () => {
  it('rewrites the budget on every migration-seeded template', async () => {
    const repo = makeRepo(
      Object.fromEntries(
        SEEDED_NAMES.map((name) => [
          name,
          templateDoc(name, [budgetElement()]),
        ]),
      ),
    );

    await run(repo);

    expect(repo.updateById).toHaveBeenCalledTimes(4);
    SEEDED_NAMES.forEach((name) => {
      expect(
        writtenBudget(repo, name).categories.map(({ label }) => label),
      ).toEqual(['Revenue', 'Operating Expenditure', 'Capital Expenditure']);
    });
  });

  it('writes the four legacy Capital Expenditure fields', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [budgetElement()]),
    });

    await run(repo);

    const capital = writtenBudget(repo, 'Standard Template').categories.find(
      ({ kind }) => kind === EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    )!;

    expect(capital.fields.map(({ label }) => label)).toEqual([
      'Motor Vehicle',
      'IT Infrastructure and Telecommunication',
      'Furniture, Office Equipment & Computers',
      'Software',
    ]);
  });

  it('writes the four legacy Operating Expenditure groups', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [budgetElement()]),
    });

    await run(repo);

    const operating = writtenBudget(repo, 'Standard Template').categories.find(
      ({ kind }) => kind === EBudgetCategoryKind.EXPENDITURE,
    )!;

    expect(operating.groups.map(({ label }) => label)).toEqual([
      'Salaries & Other Personal Expenses',
      'Professional Services Fees',
      'General',
      'Travel & Meetings',
    ]);
  });

  it("leaves the element's own identity, label and required flag alone", async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [budgetElement()]),
    });

    await run(repo);

    expect(writtenBudget(repo, 'Standard Template')).toMatchObject({
      uid: 'budget-uid',
      label: 'Budget',
      required: true,
    });
  });

  it('leaves every other item in the section alone', async () => {
    const subsection = {
      uid: 'sub-1',
      type: ETemplateItemType.SUBSECTION,
      order: 2,
      predefinedText: [{ kind: 'text', value: 'Notes' }],
    };
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        budgetElement(),
        subsection,
      ]),
    });

    await run(repo);

    const call = repo.updateById.mock.calls[0];
    const items = (call[1].sections as { items: unknown[] }[])[1].items;
    expect(items[1]).toEqual(subsection);
  });

  it('is a no-op when the legacy structure is already there (re-run safe)', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [
        budgetElement(buildLegacyTemplateBudget()),
      ]),
    });

    await run(repo);

    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('skips a template with no Budget element', async () => {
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
        budgetElement(),
      ]),
    });

    await run(repo);

    expect(repo.findByName).not.toHaveBeenCalledWith('PA custom template');
    expect(repo.updateById).not.toHaveBeenCalled();
  });

  it('propagates a write failure', async () => {
    const repo = makeRepo({
      'Standard Template': templateDoc('Standard Template', [budgetElement()]),
    });
    repo.updateById.mockRejectedValue(new Error('write concern'));

    await expect(run(repo)).rejects.toThrow('write concern');
  });
});

describe('hasLegacyBudgetStructure', () => {
  it('recognises the legacy structure', () => {
    expect(hasLegacyBudgetStructure(buildLegacyTemplateBudget())).toBe(true);
  });

  it('rejects the twelve-group default', () => {
    expect(hasLegacyBudgetStructure(buildDefaultTemplateBudget())).toBe(false);
  });

  it('rejects a category count that does not match', () => {
    expect(hasLegacyBudgetStructure(buildLegacyTemplateBudget().slice(1))).toBe(
      false,
    );
  });

  it('rejects a legacy-looking set whose Capital Expenditure grew', () => {
    const categories = buildLegacyTemplateBudget();
    categories[2].fields.push({
      uid: 'extra',
      label: 'Vaults and Safes',
      order: 4,
    });

    expect(hasLegacyBudgetStructure(categories)).toBe(false);
  });

  it('rejects a set whose categories were reordered', () => {
    const [revenue, operating, capital] = buildLegacyTemplateBudget();

    expect(hasLegacyBudgetStructure([operating, revenue, capital])).toBe(false);
  });

  it('rejects a malformed category', () => {
    const categories = buildLegacyTemplateBudget() as unknown[];
    categories[0] = { kind: EBudgetCategoryKind.REVENUE };

    expect(hasLegacyBudgetStructure(categories)).toBe(false);
  });

  it('rejects anything that is not an array', () => {
    expect(hasLegacyBudgetStructure(undefined)).toBe(false);
    expect(hasLegacyBudgetStructure(null)).toBe(false);
    expect(hasLegacyBudgetStructure({})).toBe(false);
  });
});
