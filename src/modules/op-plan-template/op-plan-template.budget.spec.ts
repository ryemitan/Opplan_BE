import { BadRequestException, ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { EBudgetCategoryKind } from '../../common/enums/budget-category-kind.enum';
import { EOperationPlanEntityType } from '../../common/enums/operation-plan.enum';

/**
 * Unit tests for the budget-element template validation (Add Budget Element).
 * The validators operate on the stored `sections` array; we call them directly
 * with a bare service (no repo/redis needed) — `validateBudgetElement` is the
 * hard-invariant check run on save, `validateBudgetElementForPublish` the
 * publish-time content minimums.
 */
describe('OpPlanTemplateService — budget element validation', () => {
  const service = new OpPlanTemplateService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const field = (uid: string, order: number) => ({ uid, label: 'F', order });

  // A structurally valid budget: dynamic categories (Revenue + Expenditure)
  // plus the single fixed Capital Expenditure, each with content.
  // Typed loosely so tests can mutate nested fields freely.
  const validBudget = (overrides: Record<string, unknown> = {}): any => ({
    uid: 'b1',
    type: ETemplateItemType.BUDGET,
    order: 1,
    required: true,
    categories: [
      {
        uid: 'rev',
        kind: EBudgetCategoryKind.REVENUE,
        label: 'Revenue',
        order: 0,
        fields: [field('rf1', 0)],
        groups: [],
      },
      {
        uid: 'op',
        kind: EBudgetCategoryKind.EXPENDITURE,
        label: 'Operating Expenditure',
        order: 1,
        fields: [],
        groups: [
          {
            uid: 'g1',
            label: 'Salaries',
            order: 0,
            fields: [field('gf1', 0)],
            groups: [],
          },
        ],
      },
      {
        uid: 'cap',
        kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
        label: 'Capital Expenditure',
        order: 2,
        fields: [field('cf1', 0)],
        groups: [],
      },
    ],
    ...overrides,
  });

  const category = (
    uid: string,
    kind: EBudgetCategoryKind,
    order: number,
  ): any => ({
    uid,
    kind,
    label: uid,
    order,
    fields: [field(`${uid}-f`, 0)],
    groups: [],
  });

  const sectionsWith = (...items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // `validateBudgetElement` is private; reach it via a cast for the unit test.
  const validate = (sections: unknown[]) =>
    (
      service as unknown as {
        validateBudgetElement: (s: unknown[]) => void;
      }
    ).validateBudgetElement(sections);

  describe('validateBudgetElement (hard invariants, on save)', () => {
    it('accepts a single, well-formed budget element', () => {
      expect(() => validate(sectionsWith(validBudget()))).not.toThrow();
    });

    it('is a no-op when there is no budget element', () => {
      const subsection = {
        uid: 's-item',
        type: ETemplateItemType.SUBSECTION,
        order: 1,
        label: '',
        required: false,
        predefinedText: [],
      };
      expect(() => validate(sectionsWith(subsection))).not.toThrow();
    });

    it('rejects a second budget element (even in another section)', () => {
      const sections = [
        { uid: 's1', titleFormat: [], order: 1, items: [validBudget()] },
        {
          uid: 's2',
          titleFormat: [],
          order: 2,
          items: [validBudget({ uid: 'b2' })],
        },
      ];
      expect(() => validate(sections)).toThrow(ConflictException);
      try {
        validate(sections);
      } catch (e) {
        expect((e as ConflictException).getResponse()).toMatchObject({
          error_code: 221,
        });
      }
    });

    it('accepts any number of Revenue and Expenditure categories in any order', () => {
      const dynamic = validBudget({
        categories: [
          category('exp1', EBudgetCategoryKind.EXPENDITURE, 0),
          category('rev1', EBudgetCategoryKind.REVENUE, 1),
          category('exp2', EBudgetCategoryKind.EXPENDITURE, 2),
          category('rev2', EBudgetCategoryKind.REVENUE, 3),
          category('cap', EBudgetCategoryKind.CAPITAL_EXPENDITURE, 4),
        ],
      });
      expect(() => validate(sectionsWith(dynamic))).not.toThrow();
    });

    it('rejects when there is no Capital Expenditure category', () => {
      const noCapital = validBudget({
        categories: [
          category('rev', EBudgetCategoryKind.REVENUE, 0),
          category('exp', EBudgetCategoryKind.EXPENDITURE, 1),
        ],
      });
      expect(() => validate(sectionsWith(noCapital))).toThrow(
        BadRequestException,
      );
      try {
        validate(sectionsWith(noCapital));
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 222,
        });
      }
    });

    it('rejects when there is more than one Capital Expenditure category', () => {
      const twoCapital = validBudget({
        categories: [
          category('rev', EBudgetCategoryKind.REVENUE, 0),
          category('cap1', EBudgetCategoryKind.CAPITAL_EXPENDITURE, 1),
          category('cap2', EBudgetCategoryKind.CAPITAL_EXPENDITURE, 2),
        ],
      });
      expect(() => validate(sectionsWith(twoCapital))).toThrow(
        BadRequestException,
      );
    });

    it('rejects a legacy / invalid category type', () => {
      // The legacy `operating_expenditure` kind is no longer in the enum; pass
      // it as a raw string to prove the service still rejects such data.
      const legacyKind = validBudget({
        categories: [
          category('rev', EBudgetCategoryKind.REVENUE, 0),
          category('op', 'operating_expenditure' as EBudgetCategoryKind, 1),
          category('cap', EBudgetCategoryKind.CAPITAL_EXPENDITURE, 2),
        ],
      });
      expect(() => validate(sectionsWith(legacyKind))).toThrow(
        BadRequestException,
      );
      try {
        validate(sectionsWith(legacyKind));
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 226,
        });
      }
    });

    it('rejects hiddenForEntities on a non-Revenue category', () => {
      const budget = validBudget();
      budget.categories[1].hiddenForEntities = [
        { id: 5, type: EOperationPlanEntityType.DEPARTMENT },
      ];
      expect(() => validate(sectionsWith(budget))).toThrow(BadRequestException);
      try {
        validate(sectionsWith(budget));
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 227,
        });
      }
    });

    it('allows multiple Revenue categories each with hiddenForEntities', () => {
      const budget = validBudget({
        categories: [
          {
            ...category('rev1', EBudgetCategoryKind.REVENUE, 0),
            hiddenForEntities: [
              { id: 1, type: EOperationPlanEntityType.DEPARTMENT },
            ],
          },
          {
            ...category('rev2', EBudgetCategoryKind.REVENUE, 1),
            hiddenForEntities: [
              { id: 2, type: EOperationPlanEntityType.DEPARTMENT },
              { id: 3, type: EOperationPlanEntityType.DIVISION },
            ],
          },
          category('cap', EBudgetCategoryKind.CAPITAL_EXPENDITURE, 2),
        ],
      });
      expect(() => validate(sectionsWith(budget))).not.toThrow();
    });

    it('allows hiddenForEntities on the Revenue category', () => {
      const budget = validBudget();
      budget.categories[0].hiddenForEntities = [
        { id: 5, type: EOperationPlanEntityType.DEPARTMENT },
        { id: 9, type: EOperationPlanEntityType.DIVISION },
      ];
      expect(() => validate(sectionsWith(budget))).not.toThrow();
    });

    it('rejects duplicate uids anywhere in the tree', () => {
      const budget = validBudget();
      // Collide a field uid with the category uid.
      budget.categories[0].fields[0].uid = 'rev';
      expect(() => validate(sectionsWith(budget))).toThrow(BadRequestException);
      try {
        validate(sectionsWith(budget));
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 223,
        });
      }
    });
  });

  describe('validateBudgetElementForPublish (content minimums)', () => {
    it('accepts a budget where every category/group has content', () => {
      expect(() =>
        service.validateBudgetElementForPublish(
          sectionsWith(validBudget()) as never,
        ),
      ).not.toThrow();
    });

    it('rejects a category with no fields and no groups', () => {
      const budget = validBudget();
      budget.categories[2].fields = [];
      budget.categories[2].groups = [];
      expect(() =>
        service.validateBudgetElementForPublish(sectionsWith(budget) as never),
      ).toThrow(BadRequestException);
    });

    it('rejects a group with no fields and no sub-groups', () => {
      const budget = validBudget();
      budget.categories[1].groups[0].fields = [];
      budget.categories[1].groups[0].groups = [];
      expect(() =>
        service.validateBudgetElementForPublish(sectionsWith(budget) as never),
      ).toThrow(BadRequestException);
    });

    it('rejects an empty sub-group', () => {
      const budget = validBudget();
      budget.categories[1].groups[0].groups = [
        { uid: 'sg1', label: 'Sub', order: 0, fields: [] },
      ];
      expect(() =>
        service.validateBudgetElementForPublish(sectionsWith(budget) as never),
      ).toThrow(BadRequestException);
    });
  });

  describe('getDefaultBudgetStructure', () => {
    it('returns a blueprint that satisfies the hard invariants and publish minimums', () => {
      const { categories } = service.getDefaultBudgetStructure();
      const budget = {
        uid: 'b1',
        type: ETemplateItemType.BUDGET,
        order: 1,
        required: true,
        categories,
      };
      expect(() => validate(sectionsWith(budget))).not.toThrow();
      expect(() =>
        service.validateBudgetElementForPublish(sectionsWith(budget) as never),
      ).not.toThrow();
    });
  });
});
