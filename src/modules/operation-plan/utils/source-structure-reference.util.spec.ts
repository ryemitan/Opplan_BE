import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';
import { TemplateItem } from '@modules/op-plan-template/types/template-item.type';
import {
  MaterializationTemplate,
  MaterializationTemplateSection,
} from '@modules/operation-plan/utils/materialize-template.util';
import {
  buildTemplateStructureReference,
  LEGACY_STRUCTURE_REFERENCE,
} from '@modules/operation-plan/utils/source-structure-reference.util';

const subsectionItem = (
  order: number,
  predefinedText: unknown[],
  visibleForSubsidiary = true,
): TemplateItem =>
  ({
    uid: `sub-${order}`,
    type: ETemplateItemType.SUBSECTION,
    order,
    required: false,
    visibleForSubsidiary,
    predefinedText,
  }) as unknown as TemplateItem;

const textAreaItem = (
  order: number,
  predefinedText: unknown[],
  visibleForSubsidiary = true,
): TemplateItem =>
  ({
    uid: `text-${order}`,
    type: ETemplateItemType.TEXT_AREA,
    order,
    label: 'Text',
    required: false,
    visibleForSubsidiary,
    predefinedText,
  }) as unknown as TemplateItem;

const section = (
  uid: string,
  order: number,
  items: TemplateItem[],
  visibleForSubsidiary = true,
): MaterializationTemplateSection => ({
  uid,
  order,
  visibleForSubsidiary,
  items,
});

describe('buildTemplateStructureReference', () => {
  it('builds slots from template items with the subsidiary filter', () => {
    const template: MaterializationTemplate = {
      sections: [
        section('s1', 0, [
          // Out of order on purpose — slots must follow item `order`.
          textAreaItem(3, []),
          subsectionItem(1, [{ kind: 'text', value: 'Mission' }]),
          subsectionItem(2, [{ kind: 'text', value: '  ' }]),
          subsectionItem(4, [], false), // subsidiary-invisible
        ]),
        section('s2', 1, [subsectionItem(1, [])], false), // invisible section
      ],
    };

    const departmentRef = buildTemplateStructureReference(template, false);
    expect(departmentRef.get('s1')).toEqual({
      subsectionSlots: [
        { hasPredefinedText: true },
        // Whitespace-only text segment does not count as configured.
        { hasPredefinedText: false },
        { hasPredefinedText: false },
      ],
      descriptionSlots: [{ hasPredefinedText: false }],
      tableKind: null,
    });
    // Token-only predefined text counts as configured.
    const tokenRef = buildTemplateStructureReference(
      {
        sections: [
          section('s1', 0, [
            subsectionItem(1, [
              { kind: 'token', token: ETemplateTitleToken.ORG_SHORT_NAME },
            ]),
          ]),
        ],
      },
      false,
    );
    expect(tokenRef.get('s1')?.subsectionSlots).toEqual([
      { hasPredefinedText: true },
    ]);

    const subsidiaryRef = buildTemplateStructureReference(template, true);
    // Invisible section excluded entirely; invisible item excluded from slots.
    expect(subsidiaryRef.has('s2')).toBe(false);
    expect(subsidiaryRef.get('s1')?.subsectionSlots).toHaveLength(2);
  });

  it('marks the section table kind from the template item type', () => {
    const tableItem = {
      uid: 'table-1',
      type: ETemplateItemType.TABLE,
      order: 1,
      required: false,
      visibleForSubsidiary: true,
      columns: [{ uid: 'c1', label: 'Col' }],
    } as unknown as TemplateItem;
    const risksItem = {
      ...tableItem,
      uid: 'risks-1',
      type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
    } as unknown as TemplateItem;

    const reference = buildTemplateStructureReference(
      {
        sections: [
          section('plain', 0, [tableItem]),
          section('risks', 1, [risksItem]),
          section('none', 2, []),
        ],
      },
      false,
    );

    expect(reference.get('plain')?.tableKind).toBe('table');
    expect(reference.get('risks')?.tableKind).toBe('risksMitigants');
    expect(reference.get('none')?.tableKind).toBeNull();
  });

  // AOP-6971: with several tables in one section the kind follows the FIRST
  // item, matching materialization stamping `section.table` from the first
  // table — a last-wins reference would name a different table than the field
  // it describes.
  it('takes the table kind from the first table when a section holds several', () => {
    const item = (
      uid: string,
      type: ETemplateItemType,
      order: number,
    ): TemplateItem =>
      ({
        uid,
        type,
        order,
        required: false,
        visibleForSubsidiary: true,
        columns: [{ uid: 'c1', label: 'Col' }],
      }) as unknown as TemplateItem;

    const reference = buildTemplateStructureReference(
      {
        sections: [
          section('plain-first', 0, [
            item('t-1', ETemplateItemType.TABLE, 1),
            item('r-1', ETemplateItemType.RISKS_MITIGANTS_TABLE, 2),
          ]),
          section('risks-first', 1, [
            item('r-2', ETemplateItemType.RISKS_MITIGANTS_TABLE, 1),
            item('t-2', ETemplateItemType.TABLE, 2),
          ]),
        ],
      },
      false,
    );

    expect(reference.get('plain-first')?.tableKind).toBe('table');
    expect(reference.get('risks-first')?.tableKind).toBe('risksMitigants');
  });
});

describe('LEGACY_STRUCTURE_REFERENCE', () => {
  it('legacy reference mirrors getOpPlanPreFilledFields structure', () => {
    // Edit-guard: pins the hand-derived counts against accidental edits. The
    // derivation itself is exercised by the Phase 4 legacy e2e case.
    expect([...LEGACY_STRUCTURE_REFERENCE.keys()]).toEqual([
      'section1',
      'section2',
      'section3',
      'section4',
      'section6',
      'section7',
      'section8',
    ]);
    expect(LEGACY_STRUCTURE_REFERENCE.get('section1')).toMatchObject({
      subsectionSlots: [
        { hasPredefinedText: true },
        { hasPredefinedText: true },
        { hasPredefinedText: true },
      ],
      descriptionSlots: [
        { hasPredefinedText: false },
        { hasPredefinedText: false },
        { hasPredefinedText: false },
      ],
      tableKind: null,
    });
    expect(LEGACY_STRUCTURE_REFERENCE.get('section6')).toMatchObject({
      subsectionSlots: [{ hasPredefinedText: true }],
      descriptionSlots: [{ hasPredefinedText: false }],
    });
    expect(LEGACY_STRUCTURE_REFERENCE.get('section8')?.tableKind).toBe(
      'risksMitigants',
    );
    // The deprecated legacy section5 must stay absent — its content is
    // excluded from mapping (AOP-1214 deleted it on copy).
    expect(LEGACY_STRUCTURE_REFERENCE.has('section5')).toBe(false);
  });
});
