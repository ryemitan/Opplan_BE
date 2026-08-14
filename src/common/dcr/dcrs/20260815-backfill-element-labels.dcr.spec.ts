import { ESectionContentType } from '@common/enums/operation-plan.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import {
  backfillSectionLabels,
  PlanSection,
} from './20260815-backfill-element-labels.dcr';

/**
 * AOP-6968: the DCR stamps the element labels materialization used to drop onto
 * plans created before the fix. These cover the matching rules — the whole risk
 * of the migration.
 */
describe('backfillSectionLabels (AOP-6968 DCR)', () => {
  const keyProcessesItem = (label?: string) => ({
    type: ETemplateItemType.KEY_PROCESSES,
    order: 1,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
    columns: [{ uid: 'kp-c1', label: 'Step', mandatory: true }],
  });

  const budgetItem = (label?: string) => ({
    type: ETemplateItemType.BUDGET,
    order: 2,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
  });

  const manpowerItem = (label?: string) => ({
    type: ETemplateItemType.MANPOWER_TABLE,
    order: 3,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
    columns: [
      { uid: 'mp-c1', label: 'Unit', mandatory: true },
      { uid: 'mp-c2', label: 'Head count', mandatory: false },
    ],
  });

  const textAreaItem = (order: number, label?: string) => ({
    type: ETemplateItemType.TEXT_AREA,
    order,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
  });

  const templateSection = (items: Record<string, unknown>[]) => ({
    uid: 'sec-1',
    items,
  });

  /** The pre-fix plan shape: every element present, no label anywhere. */
  const unlabelledSection = (): PlanSection => ({
    templateSectionUid: 'sec-1',
    content: [
      { uid: 'c-1', type: ESectionContentType.DESCRIPTION },
      { uid: 'c-2', type: ESectionContentType.DESCRIPTION },
    ],
    keyProcessesTable: { columns: [], data: [] },
    budgetData: { uid: 'budget-1', categories: [] },
    manpower: [],
  });

  const fullTemplate = () =>
    templateSection([
      keyProcessesItem('Core Processes'),
      budgetItem('Financials'),
      manpowerItem('Staffing'),
      textAreaItem(4, 'Intro'),
      textAreaItem(5, 'Outlook'),
    ]);

  it('stamps every missing named-element label', () => {
    const section = unlabelledSection();

    const result = backfillSectionLabels(section, fullTemplate(), false);

    expect(result).toEqual({ changed: true, textAreasSkipped: false });
    expect(section.keyProcessesTable.label).toBe('Core Processes');
    expect(section.budgetData.label).toBe('Financials');
    expect(section.manpowerTable).toEqual({
      label: 'Staffing',
      columns: [
        { uid: 'mp-c1', label: 'Unit', mandatory: true },
        { uid: 'mp-c2', label: 'Head count', mandatory: false },
      ],
    });
  });

  it('maps Text Area labels positionally when the counts agree', () => {
    const section = unlabelledSection();

    backfillSectionLabels(section, fullTemplate(), false);

    expect(section.content.map((entry) => entry.label)).toEqual([
      'Intro',
      'Outlook',
    ]);
  });

  it('leaves Text Areas alone when the plan gained or lost one', () => {
    // The user added a third Text Area through "+ Add Field", so the Nth entry
    // is no longer certainly the Nth template element. Mislabelling is worse
    // than no label, so the pass is skipped — the named elements still land.
    const section = unlabelledSection();
    section.content.push({ uid: 'c-3', type: ESectionContentType.DESCRIPTION });

    const result = backfillSectionLabels(section, fullTemplate(), false);

    expect(result).toEqual({ changed: true, textAreasSkipped: true });
    expect(section.content.every((entry) => !('label' in entry))).toBe(true);
    expect(section.keyProcessesTable.label).toBe('Core Processes');
  });

  it("ignores a Subsection's own description entry when counting Text Areas", () => {
    const section: PlanSection = {
      templateSectionUid: 'sec-1',
      content: [
        { uid: 'sub-1', type: ESectionContentType.SUBSECTION },
        // The subsection's body, not an element — the builder pairs it by uid.
        { uid: 'sub-1-description', type: ESectionContentType.DESCRIPTION },
        { uid: 'c-1', type: ESectionContentType.DESCRIPTION },
      ],
    };

    const result = backfillSectionLabels(
      section,
      templateSection([textAreaItem(1, 'Intro')]),
      false,
    );

    expect(result.textAreasSkipped).toBe(false);
    expect(section.content[1]).not.toHaveProperty('label');
    expect(section.content[2].label).toBe('Intro');
  });

  it('writes nothing when every template label is blank', () => {
    const section = unlabelledSection();

    const result = backfillSectionLabels(
      section,
      templateSection([
        keyProcessesItem(),
        budgetItem(),
        manpowerItem(),
        textAreaItem(4),
        textAreaItem(5),
      ]),
      false,
    );

    // A blank label must stay absent — the fixed builder then renders no
    // heading, which is the expected behaviour. Manpower is the exception: its
    // columns are worth backfilling on their own.
    expect(section.keyProcessesTable).not.toHaveProperty('label');
    expect(section.budgetData).not.toHaveProperty('label');
    expect(section.manpowerTable).toEqual({
      columns: [
        { uid: 'mp-c1', label: 'Unit', mandatory: true },
        { uid: 'mp-c2', label: 'Head count', mandatory: false },
      ],
    });
    expect(result.changed).toBe(true);
  });

  it('never overwrites a label the plan already carries', () => {
    const section = unlabelledSection();
    section.keyProcessesTable = {
      label: 'Already there',
      columns: [],
      data: [],
    };
    section.budgetData = { uid: 'b', label: 'Already there', categories: [] };
    section.manpowerTable = { label: 'Already there', columns: [] };
    section.content = [
      { uid: 'c-1', type: ESectionContentType.DESCRIPTION, label: 'Kept' },
      { uid: 'c-2', type: ESectionContentType.DESCRIPTION, label: 'Kept too' },
    ];

    const result = backfillSectionLabels(section, fullTemplate(), false);

    expect(result.changed).toBe(false);
    expect(section.keyProcessesTable.label).toBe('Already there');
    expect(section.manpowerTable).toEqual({
      label: 'Already there',
      columns: [],
    });
    expect(section.content.map((entry) => entry.label)).toEqual([
      'Kept',
      'Kept too',
    ]);
  });

  it('skips an element the section does not have', () => {
    const section: PlanSection = { templateSectionUid: 'sec-1' };

    const result = backfillSectionLabels(section, fullTemplate(), false);

    expect(result.changed).toBe(false);
    expect(section).not.toHaveProperty('manpowerTable');
  });

  it('honours the Subsidiary visibility filter', () => {
    // A subsidiary plan was never created with these elements, so the DCR must
    // not invent them — mirrors materialization's own filter.
    const section = unlabelledSection();

    const result = backfillSectionLabels(section, fullTemplate(), true);

    expect(result.changed).toBe(false);
    expect(section).not.toHaveProperty('manpowerTable');
    expect(section.keyProcessesTable).not.toHaveProperty('label');
  });
});
