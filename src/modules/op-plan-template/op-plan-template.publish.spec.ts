import { BadRequestException, ConflictException } from '@nestjs/common';
import { OpPlanTemplateService } from './op-plan-template.service';
import { ETemplateItemType } from './enums/template-item-type.enum';
import { ETemplateTitleToken } from './enums/template-title-token.enum';
import { EOpPlanTemplateStatus } from './enums/op-plan-template-status.enum';
import { PUBLISH_YEAR_HORIZON } from './op-plan-template.constants';

/**
 * Unit tests for Publish (AOP-567): publish-time template validation, year
 * availability, and the publish flow guards. Repo + Redis are mocked.
 */
describe('OpPlanTemplateService — publish (AOP-567)', () => {
  let repo: any;
  let redis: any;
  let service: OpPlanTemplateService;

  const user = { id: 1, firstName: 'Ihor', lastName: 'S' } as any;

  beforeEach(() => {
    repo = {
      findById: jest.fn(),
      updateById: jest.fn(),
      existsPublishedByYear: jest.fn().mockResolvedValue(false),
      findPublishedYears: jest.fn().mockResolvedValue([]),
    };
    redis = { getTemplateEditLock: jest.fn().mockResolvedValue(null) };
    service = new OpPlanTemplateService(
      repo,
      redis,
      {} as never,
      { forUser: jest.fn().mockResolvedValue(null) } as never,
      {} as never,
    );
  });

  const item = (type: ETemplateItemType, extra: Record<string, unknown> = {}) =>
    ({ uid: `${type}-1`, type, order: 1, ...extra }) as any;

  const validBudget = () =>
    item(ETemplateItemType.BUDGET, {
      required: true,
      categories: [
        {
          uid: 'cat',
          kind: 'revenue',
          label: 'Revenue',
          order: 0,
          fields: [{ uid: 'f', label: 'Interest', order: 0 }],
          groups: [],
        },
      ],
    });

  // A publishable Work Programmes element (AOP-6181): ≥1 pillar, each pillar
  // named, each table labelled. `overrides` swaps the pillars for the
  // empty/incomplete rejection cases.
  const validWorkProgrammes = (overrides: Record<string, unknown> = {}) =>
    item(ETemplateItemType.WORK_PROGRAMMES, {
      required: true,
      pillars: [
        {
          uid: 'p1',
          order: 1,
          name: 'Pillar 1',
          tables: [
            {
              uid: 't1',
              order: 1,
              required: false,
              label: [{ kind: 'text', value: 'Strategic Initiatives' }],
              columns: [{ uid: 'c1', label: 'Initiative' }],
            },
          ],
          assignedEntities: [],
        },
      ],
      ...overrides,
    });

  const allMandatoryItems = () => [
    item(ETemplateItemType.OP_PLAN_ELEMENTS, { required: true }),
    validBudget(),
    item(ETemplateItemType.KEY_PROCESSES, {
      required: true,
      columns: [{ uid: 'k', label: 'Key Processes', mandatory: true }],
    }),
    item(ETemplateItemType.MANPOWER_TABLE, {
      required: true,
      columns: [{ uid: 'm', label: 'Staff', mandatory: true }],
    }),
    validWorkProgrammes(),
  ];

  const sectionsWith = (items: unknown[]) => [
    { uid: 's1', titleFormat: [], order: 1, items },
  ];

  // Swap the Work Programmes element in the mandatory set for a variant.
  const withWorkProgrammes = (wp: unknown) =>
    allMandatoryItems().map((i) =>
      i.type === ETemplateItemType.WORK_PROGRAMMES ? wp : i,
    );

  const pillar = (overrides: Record<string, unknown> = {}) => ({
    uid: 'p1',
    order: 1,
    name: 'Pillar 1',
    tables: [
      {
        uid: 't1',
        order: 1,
        required: false,
        label: [{ kind: 'text', value: 'Strategic Initiatives' }],
        columns: [{ uid: 'c1', label: 'Initiative' }],
      },
    ],
    assignedEntities: [],
    ...overrides,
  });

  const assignedToken = {
    kind: 'token',
    token: ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES,
  };

  const TITLE_FORMAT = [{ kind: 'text', value: 'OP Plan' }];

  const validateForPublish = (sections: unknown[], tf: unknown) =>
    (
      service as unknown as {
        validateTemplateForPublish: (s: unknown[], t: unknown) => void;
      }
    ).validateTemplateForPublish(sections, tf);

  // ─── validateTemplateForPublish ─────────────────────────────────────────────

  describe('validateTemplateForPublish', () => {
    it('passes a complete template (all mandatory + valid budget + title)', () => {
      expect(() =>
        validateForPublish(sectionsWith(allMandatoryItems()), TITLE_FORMAT),
      ).not.toThrow();
    });

    it('rejects an empty OP Plan Name Format (236)', () => {
      expect(() =>
        validateForPublish(sectionsWith(allMandatoryItems()), []),
      ).toThrow(BadRequestException);
      try {
        validateForPublish(sectionsWith(allMandatoryItems()), []);
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 236,
        });
      }
    });

    it('rejects a missing mandatory element and lists its name (237)', () => {
      const withoutBudget = allMandatoryItems().filter(
        (i) => i.type !== ETemplateItemType.BUDGET,
      );
      try {
        validateForPublish(sectionsWith(withoutBudget), TITLE_FORMAT);
        throw new Error('should have thrown');
      } catch (e) {
        const res = (e as BadRequestException).getResponse() as any;
        expect(res.error_code).toBe(237);
        expect(res.missingElements).toEqual(['Budget']);
        expect(res.message).toContain('Budget');
        expect(res.message).not.toContain('{elements}');
      }
    });

    it('lists every missing mandatory element', () => {
      try {
        validateForPublish(sectionsWith([]), TITLE_FORMAT);
        throw new Error('should have thrown');
      } catch (e) {
        const res = (e as BadRequestException).getResponse() as any;
        expect(res.missingElements).toEqual([
          'OP Plan Elements',
          'Budget',
          'Key Processes Table',
          'Manpower Table',
          'Work Programmes',
        ]);
      }
    });

    it('rejects a template missing only the Work Programmes element (237, AOP-6610)', () => {
      const withoutWorkProgrammes = allMandatoryItems().filter(
        (i) => i.type !== ETemplateItemType.WORK_PROGRAMMES,
      );
      try {
        validateForPublish(sectionsWith(withoutWorkProgrammes), TITLE_FORMAT);
        throw new Error('should have thrown');
      } catch (e) {
        const res = (e as BadRequestException).getResponse() as any;
        expect(res.error_code).toBe(237);
        expect(res.missingElements).toEqual(['Work Programmes']);
        expect(res.message).toContain('Work Programmes');
      }
    });

    it('rejects when the Budget element fails publish-time minimums', () => {
      const emptyBudget = item(ETemplateItemType.BUDGET, {
        required: true,
        categories: [
          {
            uid: 'c',
            kind: 'revenue',
            label: 'R',
            order: 0,
            fields: [],
            groups: [],
          },
        ],
      });
      const items = allMandatoryItems().map((i) =>
        i.type === ETemplateItemType.BUDGET ? emptyBudget : i,
      );
      expect(() =>
        validateForPublish(sectionsWith(items), TITLE_FORMAT),
      ).toThrow(BadRequestException);
    });

    // ─── Work Programmes publish gate (AOP-6181) ─────────────────────────────

    it('allows publish when Work Programmes element is complete', () => {
      expect(() =>
        validateForPublish(sectionsWith(allMandatoryItems()), TITLE_FORMAT),
      ).not.toThrow();
    });

    it('blocks publish when Work Programmes element is empty', () => {
      const items = withWorkProgrammes(validWorkProgrammes({ pillars: [] }));
      try {
        validateForPublish(sectionsWith(items), TITLE_FORMAT);
        throw new Error('should have thrown');
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 270,
        });
      }
    });

    it('blocks publish when a pillar name or table label is empty', () => {
      const emptyName = withWorkProgrammes(
        validWorkProgrammes({ pillars: [pillar({ name: '' })] }),
      );
      try {
        validateForPublish(sectionsWith(emptyName), TITLE_FORMAT);
        throw new Error('should have thrown');
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 271,
        });
      }

      const emptyLabel = withWorkProgrammes(
        validWorkProgrammes({
          pillars: [
            pillar({
              tables: [
                {
                  uid: 't1',
                  order: 1,
                  required: false,
                  label: [],
                  columns: [{ uid: 'c1', label: 'Initiative' }],
                },
              ],
            }),
          ],
        }),
      );
      try {
        validateForPublish(sectionsWith(emptyLabel), TITLE_FORMAT);
        throw new Error('should have thrown');
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 271,
        });
      }
    });

    it('blocks publish when the assigned-entities token is used outside a pillar-table label', () => {
      // Token in the OP Plan Name Format → rejected.
      try {
        validateForPublish(sectionsWith(allMandatoryItems()), [assignedToken]);
        throw new Error('should have thrown');
      } catch (e) {
        expect((e as BadRequestException).getResponse()).toMatchObject({
          error_code: 272,
        });
      }

      // The same token INSIDE a pillar-table label is allowed.
      const wpWithToken = withWorkProgrammes(
        validWorkProgrammes({
          pillars: [
            pillar({
              tables: [
                {
                  uid: 't1',
                  order: 1,
                  required: false,
                  label: [
                    { kind: 'text', value: 'to be provided by ' },
                    assignedToken,
                  ],
                  columns: [{ uid: 'c1', label: 'Initiative' }],
                },
              ],
            }),
          ],
        }),
      );
      expect(() =>
        validateForPublish(sectionsWith(wpWithToken), TITLE_FORMAT),
      ).not.toThrow();
    });
  });

  // ─── getAvailableYears ──────────────────────────────────────────────────────

  describe('getAvailableYears', () => {
    const expectedWindow = () => {
      const cy = new Date().getFullYear();
      const start = Math.max(cy, 2027);
      const end = cy + PUBLISH_YEAR_HORIZON;
      const years: number[] = [];
      for (let y = start; y <= end; y += 1) years.push(y);
      return years;
    };

    it('offers current+future years floored at 2027 when none published', async () => {
      const { years } = await service.getAvailableYears();
      expect(years).toEqual(expectedWindow());
    });

    it('excludes years that already have a published template', async () => {
      const window = expectedWindow();
      repo.findPublishedYears.mockResolvedValue([window[0]]);
      const { years } = await service.getAvailableYears();
      expect(years).not.toContain(window[0]);
      expect(years).toEqual(window.slice(1));
    });
  });

  // ─── publish flow ───────────────────────────────────────────────────────────

  describe('publish', () => {
    const publishableDoc = (over: Record<string, unknown> = {}) => ({
      _id: 'tid',
      name: 'T',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      opPlanTitleFormat: TITLE_FORMAT,
      sections: sectionsWith(allMandatoryItems()),
      ...over,
    });
    const year =
      new Date().getFullYear() + 1 >= 2027
        ? new Date().getFullYear() + 1
        : 2027;

    it('publishes: sets status Published + year', async () => {
      const doc = publishableDoc();
      repo.findById.mockResolvedValue(doc);
      repo.updateById.mockResolvedValue({
        ...doc,
        status: EOpPlanTemplateStatus.PUBLISHED,
        year,
      });

      await service.publish('tid', { year }, user);

      expect(repo.updateById).toHaveBeenCalledWith(
        'tid',
        expect.objectContaining({
          status: EOpPlanTemplateStatus.PUBLISHED,
          year,
        }),
      );
    });

    it('rejects an already-published template (235)', async () => {
      repo.findById.mockResolvedValue(
        publishableDoc({ status: EOpPlanTemplateStatus.PUBLISHED }),
      );
      await expect(service.publish('tid', { year }, user)).rejects.toThrow(
        BadRequestException,
      );
      expect(repo.updateById).not.toHaveBeenCalled();
    });

    it('rejects when locked by another user (409)', async () => {
      repo.findById.mockResolvedValue(publishableDoc());
      redis.getTemplateEditLock.mockResolvedValue({ id: 999 });
      await expect(service.publish('tid', { year }, user)).rejects.toThrow(
        ConflictException,
      );
      expect(repo.updateById).not.toHaveBeenCalled();
    });

    it('rejects when the year is already published (409)', async () => {
      repo.findById.mockResolvedValue(publishableDoc());
      repo.existsPublishedByYear.mockResolvedValue(true);
      await expect(service.publish('tid', { year }, user)).rejects.toThrow(
        ConflictException,
      );
      expect(repo.updateById).not.toHaveBeenCalled();
    });

    it('rejects a year before the window — past / pre-2027 (400)', async () => {
      repo.findById.mockResolvedValue(publishableDoc());
      await expect(
        service.publish('tid', { year: 2026 }, user),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a year beyond the 50-year horizon (400)', async () => {
      repo.findById.mockResolvedValue(publishableDoc());
      const tooFar = new Date().getFullYear() + PUBLISH_YEAR_HORIZON + 1;
      await expect(
        service.publish('tid', { year: tooFar }, user),
      ).rejects.toThrow(BadRequestException);
      expect(repo.updateById).not.toHaveBeenCalled();
    });
  });

  // ─── validateForPublish (dry-run, with/without year) ────────────────────────

  describe('validateForPublish', () => {
    const validDoc = (over: Record<string, unknown> = {}) => ({
      _id: 'tid',
      name: 'T',
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      opPlanTitleFormat: TITLE_FORMAT,
      sections: sectionsWith(allMandatoryItems()),
      ...over,
    });
    const year =
      new Date().getFullYear() + 1 >= 2027
        ? new Date().getFullYear() + 1
        : 2027;

    it('without a year: returns { valid: true }, commits nothing, skips the year check', async () => {
      repo.findById.mockResolvedValue(validDoc());
      const res = await service.validateForPublish('tid', {}, user);
      expect(res).toEqual({ valid: true });
      expect(repo.updateById).not.toHaveBeenCalled();
      expect(repo.existsPublishedByYear).not.toHaveBeenCalled();
    });

    it('with an available year: returns { valid: true }, checks the year, commits nothing', async () => {
      repo.findById.mockResolvedValue(validDoc());
      const res = await service.validateForPublish('tid', { year }, user);
      expect(res).toEqual({ valid: true });
      expect(repo.existsPublishedByYear).toHaveBeenCalledWith(year, 'tid');
      expect(repo.updateById).not.toHaveBeenCalled();
    });

    it('with a taken year: rejects 409 and commits nothing', async () => {
      repo.findById.mockResolvedValue(validDoc());
      repo.existsPublishedByYear.mockResolvedValue(true);
      await expect(
        service.validateForPublish('tid', { year }, user),
      ).rejects.toThrow(ConflictException);
      expect(repo.updateById).not.toHaveBeenCalled();
    });

    it('with an out-of-window year: rejects 400', async () => {
      repo.findById.mockResolvedValue(validDoc());
      await expect(
        service.validateForPublish('tid', { year: 2026 }, user),
      ).rejects.toThrow(BadRequestException);
    });

    it('missing mandatory element: rejects 237 even without a year (no year check reached)', async () => {
      const withoutBudget = allMandatoryItems().filter(
        (i) => i.type !== ETemplateItemType.BUDGET,
      );
      repo.findById.mockResolvedValue(
        validDoc({ sections: sectionsWith(withoutBudget) }),
      );
      await expect(service.validateForPublish('tid', {}, user)).rejects.toThrow(
        BadRequestException,
      );
      expect(repo.existsPublishedByYear).not.toHaveBeenCalled();
    });

    it('empty title format: rejects 236 regardless of the supplied year', async () => {
      repo.findById.mockResolvedValue(validDoc({ opPlanTitleFormat: [] }));
      await expect(
        service.validateForPublish('tid', { year }, user),
      ).rejects.toThrow(BadRequestException);
    });

    it('already-published template: rejects 235', async () => {
      repo.findById.mockResolvedValue(
        validDoc({ status: EOpPlanTemplateStatus.PUBLISHED }),
      );
      await expect(service.validateForPublish('tid', {}, user)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('locked by another user: rejects 409', async () => {
      repo.findById.mockResolvedValue(validDoc());
      redis.getTemplateEditLock.mockResolvedValue({ id: 999 });
      await expect(service.validateForPublish('tid', {}, user)).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
