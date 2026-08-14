import { Table } from '@common/database/schemas/table.schema';
import { createEmptyRichText } from '@common/helpers/op.helper';
import { ESectionContentType } from '@common/enums/operation-plan.enum';
import { MaterializedSection } from '@modules/operation-plan/utils/materialize-template.util';
import { mapCopiedPlanData } from '@modules/operation-plan/utils/map-copied-plan-data.util';
import {
  ISectionStructureRef,
  TStructureReference,
} from '@modules/operation-plan/utils/source-structure-reference.util';

const richText = (text: string): object => ({
  root: { children: [{ text }] },
});

const subsection = (text: string, uid?: string) => ({
  ...(uid ? { uid } : {}),
  type: ESectionContentType.SUBSECTION,
  value: { text },
});

const description = (text: string, uid?: string) => ({
  ...(uid ? { uid } : {}),
  type: ESectionContentType.DESCRIPTION,
  value: richText(text),
});

const addFieldMarker = () => ({
  type: ESectionContentType.ADD_FIELD,
  value: { addField: true },
});

const ref = (
  overrides: Partial<ISectionStructureRef> = {},
): ISectionStructureRef => ({
  subsectionSlots: [],
  descriptionSlots: [],
  tableKind: null,
  ...overrides,
});

const slots = (...hasPredefined: boolean[]) =>
  hasPredefined.map((hasPredefinedText) => ({ hasPredefinedText }));

const targetSection = (
  templateSectionUid: string,
  order: number,
  overrides: Partial<MaterializedSection> = {},
): MaterializedSection => ({
  title: `Section ${order}`,
  order,
  templateSectionUid,
  ...overrides,
});

const table = (
  header: string,
  accessorKey: string,
  rows: Record<string, unknown>[],
): Table => ({
  columns: [{ header, accessorKey }],
  data: rows,
});

const mapInput = (overrides: {
  targetSections: Record<string, MaterializedSection>;
  targetRef: TStructureReference;
  sourceSections: Record<string, unknown>;
  sourceRef: TStructureReference | null;
  actualizedManpower?: Record<string, unknown>[];
}) => ({
  actualizedManpower: [],
  ...overrides,
});

describe('mapCopiedPlanData — positional content mapping', () => {
  it('pairs sections by order with legacy numeric-key fallback', () => {
    // Legacy source: keys deliberately enumerated out of numeric order and
    // with no `order` field — pairing must follow the numeric key suffix.
    const sourceSections = {
      section3: {
        content: [subsection('from section3')],
        order: null,
        templateSectionUid: null,
      },
      section1: {
        content: [subsection('from section1')],
        order: null,
        templateSectionUid: null,
      },
    };
    const sourceRef: TStructureReference = new Map([
      ['section1', ref({ subsectionSlots: slots(false) })],
      ['section3', ref({ subsectionSlots: slots(false) })],
    ]);

    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        content: [subsection('materialized A', 'uid-a')],
      }),
      'tpl-b': targetSection('tpl-b', 1, {
        content: [subsection('materialized B', 'uid-b')],
      }),
    };
    const targetRef: TStructureReference = new Map([
      ['tpl-a', ref({ subsectionSlots: slots(false) })],
      ['tpl-b', ref({ subsectionSlots: slots(false) })],
    ]);

    mapCopiedPlanData(
      mapInput({ targetSections, targetRef, sourceSections, sourceRef }),
    );

    // 1st source section (section1) → 1st target section, 2nd → 2nd.
    expect(targetSections['tpl-a'].content?.[0].value).toEqual({
      text: 'from section1',
    });
    expect(targetSections['tpl-b'].content?.[0].value).toEqual({
      text: 'from section3',
    });
  });

  it('matches the Nth source element of a type to the Nth target element of that type', () => {
    // Source: sub, desc, sub — the 2nd SUBSECTION is the 2nd of its type even
    // though a description sits between them.
    const sourceSections = {
      section1: {
        content: [
          subsection('sub one'),
          description('desc one'),
          subsection('sub two'),
        ],
        templateSectionUid: null,
      },
    };
    const sourceRef: TStructureReference = new Map([
      [
        'section1',
        ref({
          subsectionSlots: slots(false, false),
          descriptionSlots: slots(false),
        }),
      ],
    ]);

    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        content: [
          subsection('target sub 1', 'u1'),
          subsection('target sub 2', 'u2'),
          description('target desc 1', 'u3'),
        ],
      }),
    };
    const targetRef: TStructureReference = new Map([
      [
        'tpl-a',
        ref({
          subsectionSlots: slots(false, false),
          descriptionSlots: slots(false),
        }),
      ],
    ]);

    mapCopiedPlanData(
      mapInput({ targetSections, targetRef, sourceSections, sourceRef }),
    );

    const content = targetSections['tpl-a'].content ?? [];
    expect(content[0].value).toEqual({ text: 'sub one' });
    expect(content[1].value).toEqual({ text: 'sub two' });
    expect(content[2].value).toEqual(richText('desc one'));
    // Target uids are preserved on replaced slots.
    expect((content[0] as { uid?: string }).uid).toBe('u1');
  });

  it('does not overwrite target elements with predefined text', () => {
    const sourceSections = {
      section1: {
        content: [subsection('source heading'), subsection('source second')],
        templateSectionUid: null,
      },
    };
    const sourceRef: TStructureReference = new Map([
      ['section1', ref({ subsectionSlots: slots(false, false) })],
    ]);

    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        content: [subsection('Predefined Heading', 'u1'), subsection('', 'u2')],
      }),
    };
    const targetRef: TStructureReference = new Map([
      // 1st slot has configured predefined text → it wins; 2nd is free.
      ['tpl-a', ref({ subsectionSlots: slots(true, false) })],
    ]);

    mapCopiedPlanData(
      mapInput({ targetSections, targetRef, sourceSections, sourceRef }),
    );

    const content = targetSections['tpl-a'].content ?? [];
    expect(content[0].value).toEqual({ text: 'Predefined Heading' });
    expect(content[1].value).toEqual({ text: 'source second' });
  });

  it('recreates user-added entries above the add-field marker and leaves excess target slots empty', () => {
    const sourceSections = {
      section1: {
        content: [
          subsection('template-defined'),
          // Beyond the 1-slot template prefix → user-added.
          subsection('user added heading'),
          description('user added text'),
        ],
        templateSectionUid: null,
      },
    };
    const sourceRef: TStructureReference = new Map([
      ['section1', ref({ subsectionSlots: slots(false) })],
    ]);

    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        content: [
          subsection('materialized', 'u1'),
          subsection('excess slot stays', 'u2'),
          addFieldMarker(),
        ],
      }),
    };
    const targetRef: TStructureReference = new Map([
      ['tpl-a', ref({ subsectionSlots: slots(false, false) })],
    ]);

    mapCopiedPlanData(
      mapInput({ targetSections, targetRef, sourceSections, sourceRef }),
    );

    const content = targetSections['tpl-a'].content ?? [];
    // Slot 1 copied; excess target slot 2 untouched (no 2nd source element).
    expect(content[0].value).toEqual({ text: 'template-defined' });
    expect(content[1].value).toEqual({ text: 'excess slot stays' });
    // User-added entries recreated directly above the marker, order preserved,
    // without uids (assignSectionUids stamps fresh ones later).
    expect(content[2]).toEqual(subsection('user added heading'));
    expect(content[3]).toEqual(description('user added text'));
    expect(content[4].type).toBe(ESectionContentType.ADD_FIELD);
  });

  it('copies positional table data and skips mismatched table kinds', () => {
    const sourceSections = {
      section1: {
        table: table('Custom Col', 'legacyCol', [
          { legacyCol: richText('copied cell') },
        ]),
        templateSectionUid: null,
      },
      section2: {
        table: table('Risks', 'risks', [{ risks: richText('risk cell') }]),
        templateSectionUid: null,
      },
    };
    const sourceRef: TStructureReference = new Map([
      ['section1', ref({ tableKind: 'table' })],
      // Declared risks-kind: must NOT positional-pair with a plain table.
      ['section2', ref({ tableKind: 'risksMitigants' })],
    ]);

    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        table: table('custom col', 'col-uid-1', [
          { 'col-uid-1': createEmptyRichText() },
        ]),
      }),
      'tpl-b': targetSection('tpl-b', 1, {
        table: table('Whatever', 'col-uid-2', [
          { 'col-uid-2': createEmptyRichText() },
        ]),
      }),
    };
    const targetRef: TStructureReference = new Map([
      ['tpl-a', ref({ tableKind: 'table' })],
      ['tpl-b', ref({ tableKind: 'table' })],
    ]);

    mapCopiedPlanData(
      mapInput({ targetSections, targetRef, sourceSections, sourceRef }),
    );

    // Pair 1: both plain tables → copied and re-keyed.
    expect(targetSections['tpl-a'].table?.data[0]['col-uid-1']).toEqual(
      richText('copied cell'),
    );
    // Pair 2: source is risks-kind → no positional copy (and no risks copy
    // either: the target reference declares no risks table).
    expect(targetSections['tpl-b'].table?.data[0]['col-uid-2']).toEqual(
      createEmptyRichText(),
    );
  });
});

describe('mapCopiedPlanData — unique elements', () => {
  const budget = (label: string, fieldLabel: string, value: number | null) => ({
    uid: 'budget-uid',
    categories: [
      {
        uid: 'cat-uid',
        kind: 'revenue',
        label,
        order: 0,
        fields: [{ uid: 'f-uid', label: fieldLabel, order: 0, value }],
        groups: [],
      },
    ],
  });

  it('maps unique elements presence-based across different section positions', () => {
    // Source: budget in the LAST section, key processes in the first.
    const sourceSections = {
      section1: {
        keyProcessesTable: table('Key Processes', 'keyProcesses', [
          { keyProcesses: richText('kp cell') },
        ]),
        templateSectionUid: null,
      },
      section7: { budgetData: budget('Revenue', 'Interest', 42) },
    };
    // Target: reversed placement.
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        budgetData: budget('revenue', ' interest ', null) as never,
      }),
      'tpl-b': targetSection('tpl-b', 1, {
        keyProcessesTable: table('key processes', 'col-uid-1', [
          { 'col-uid-1': createEmptyRichText() },
        ]),
      }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map(),
        sourceSections,
        sourceRef: null,
      }),
    );

    const targetBudget = targetSections['tpl-a'].budgetData as unknown as {
      categories: { fields: { value: number | null }[] }[];
    };
    expect(targetBudget.categories[0].fields[0].value).toBe(42);
    expect(
      targetSections['tpl-b'].keyProcessesTable?.data[0]['col-uid-1'],
    ).toEqual(richText('kp cell'));
  });

  it('skips unique elements missing on either side', () => {
    // Source has a budget, target does not; target has key processes, source
    // does not — nothing throws, nothing is created.
    const sourceSections = {
      section7: { budgetData: budget('Revenue', 'Interest', 42) },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        keyProcessesTable: table('Key Processes', 'col-uid-1', [
          { 'col-uid-1': createEmptyRichText() },
        ]),
      }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map(),
        sourceSections,
        sourceRef: null,
      }),
    );

    expect(targetSections['tpl-a'].budgetData).toBeUndefined();
    expect(
      targetSections['tpl-a'].keyProcessesTable?.data[0]['col-uid-1'],
    ).toEqual(createEmptyRichText());
  });

  it('never copies OP Plan Elements', () => {
    const sourceSections = {
      section4: { entities: [{ id: 1, name: 'Initiative' }] },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, { entities: [] }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map(),
        sourceSections,
        sourceRef: null,
      }),
    );

    expect(targetSections['tpl-a'].entities).toEqual([]);
  });

  it('copies work-programme table data by programme name without aliasing', () => {
    const sharedSeedTable = {
      columns: [],
      data: [{ activityToBeImplemented: createEmptyRichText() }],
    };
    const sourceSections = {
      section2: {
        workPrograms: [
          {
            id: 1,
            name: 'Trade Finance',
            strategicTable: {
              columns: [],
              data: [
                {
                  uid: 'src-row-uid',
                  activityToBeImplemented: richText('activity A'),
                },
              ],
            },
            newProductsTable: { columns: [], data: [] },
          },
          {
            id: 99,
            name: 'Source Only Programme',
            strategicTable: {
              columns: [],
              data: [{ activityToBeImplemented: richText('dropped') }],
            },
            newProductsTable: { columns: [], data: [] },
          },
        ],
      },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        workPrograms: [
          {
            id: 1,
            name: ' TRADE FINANCE ',
            strategicTableTitle: 'Strategic Initiatives and Activities',
            strategicTable: sharedSeedTable,
            newProductsTable: sharedSeedTable,
          },
          {
            id: 2,
            name: 'Target Only Programme',
            strategicTableTitle: 'Strategic Initiatives and Activities',
            strategicTable: sharedSeedTable,
            newProductsTable: sharedSeedTable,
          },
        ] as never,
      }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map(),
        sourceSections,
        sourceRef: null,
      }),
    );

    const rows = targetSections['tpl-a'].workPrograms as unknown as {
      strategicTable: { data: Record<string, unknown>[] };
      newProductsTable: { data: Record<string, unknown>[] };
    }[];
    // Name-matched (case-insensitive, trimmed): data copied, row uid stripped.
    expect(rows[0].strategicTable.data).toEqual([
      { activityToBeImplemented: richText('activity A') },
    ]);
    // The copied table is a FRESH object — the shared seed (still referenced
    // by the target-only row) must be untouched.
    expect(rows[0].strategicTable).not.toBe(sharedSeedTable);
    expect(rows[1].strategicTable).toBe(sharedSeedTable);
    expect(sharedSeedTable.data[0].activityToBeImplemented).toEqual(
      createEmptyRichText(),
    );
    // Source document is not aliased either.
    expect(
      (
        sourceSections.section2.workPrograms[0].strategicTable
          .data[0] as Record<string, unknown>
      ).uid,
    ).toBe('src-row-uid');
    // Empty source table (newProductsTable) → target keeps its seed.
    expect(rows[0].newProductsTable).toBe(sharedSeedTable);
  });

  it('copies configurable Work Programmes tables by uid', () => {
    const sourceSections = {
      section2: {
        workPrograms: [
          {
            name: 'Pillar 1',
            tables: [
              {
                uid: 't1',
                columns: [],
                data: [{ uid: 'src-row', initiative: richText('activity A') }],
              },
            ],
          },
        ],
      },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        workPrograms: [
          {
            name: 'Pillar 1',
            tables: [
              {
                uid: 't1',
                columns: [],
                data: [{ initiative: createEmptyRichText() }],
              },
            ],
          },
        ] as never,
      }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map(),
        sourceSections,
        sourceRef: null,
      }),
    );

    const rows = targetSections['tpl-a'].workPrograms as unknown as {
      tables: { uid: string; data: Record<string, unknown>[] }[];
    }[];
    // uid-matched: source data copied, row uid stripped.
    expect(rows[0].tables[0].data).toEqual([
      { initiative: richText('activity A') },
    ]);
    // Source document is not aliased.
    expect(
      (
        sourceSections.section2.workPrograms[0].tables[0].data[0] as Record<
          string,
          unknown
        >
      ).uid,
    ).toBe('src-row');
  });

  it('leaves target-only configurable tables with their empty seed', () => {
    const seedTable = {
      uid: 't2',
      columns: [],
      data: [{ initiative: createEmptyRichText() }],
    };
    const sourceSections = {
      section2: {
        workPrograms: [
          {
            name: 'Pillar 1',
            tables: [
              {
                uid: 't1',
                columns: [],
                data: [{ initiative: richText('only in source') }],
              },
            ],
          },
        ],
      },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        workPrograms: [{ name: 'Pillar 1', tables: [seedTable] }] as never,
      }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map(),
        sourceSections,
        sourceRef: null,
      }),
    );

    const rows = targetSections['tpl-a'].workPrograms as unknown as {
      tables: object[];
    }[];
    // 't2' has no uid-match in the source → the seed object is untouched.
    expect(rows[0].tables[0]).toBe(seedTable);
  });

  it('assigns actualized manpower rows to the target manpower section', () => {
    const sourceSections = {
      section6: { manpower: [{ uid: 'stale', unit: { id: 1 } }] },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, { manpower: [] }),
    };
    const actualizedManpower = [
      {
        uid: 'row-uid',
        unit: { id: 1, name: 'Unit A' },
        currentStaff: [{ uid: 'staff-uid', jobTitle: { id: 5 } }],
        requiredStaff: [],
      },
    ];

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map(),
        sourceSections,
        sourceRef: null,
        actualizedManpower,
      }),
    );

    const rows = targetSections['tpl-a'].manpower as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(rows[0].unit).toEqual({ id: 1, name: 'Unit A' });
    // uids stripped at every depth; the input rows are not aliased.
    expect(rows[0]).not.toHaveProperty('uid');
    expect((rows[0].currentStaff as object[])[0]).not.toHaveProperty('uid');
    expect(rows[0]).not.toBe(actualizedManpower[0]);
    expect(actualizedManpower[0].uid).toBe('row-uid');
  });

  it('maps only reference-free unique elements when the source structure reference is absent', () => {
    const sourceSections = {
      section1: {
        content: [subsection('must not be copied')],
        templateSectionUid: null,
      },
      section7: { budgetData: budget('Revenue', 'Interest', 42) },
      section8: {
        table: table('Risks', 'risks', [{ risks: richText('risk cell') }]),
        templateSectionUid: null,
      },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        content: [subsection('materialized', 'u1')],
        budgetData: budget('Revenue', 'Interest', null) as never,
      }),
      'tpl-b': targetSection('tpl-b', 1, {
        table: table('Risks', 'col-uid-1', [
          { 'col-uid-1': createEmptyRichText() },
        ]),
      }),
    };
    const targetRef: TStructureReference = new Map([
      ['tpl-a', ref({ subsectionSlots: slots(false) })],
      ['tpl-b', ref({ tableKind: 'risksMitigants' })],
    ]);

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef,
        sourceSections,
        sourceRef: null,
      }),
    );

    // Content and risks table untouched (need the source reference)…
    expect(targetSections['tpl-a'].content?.[0].value).toEqual({
      text: 'materialized',
    });
    expect(targetSections['tpl-b'].table?.data[0]['col-uid-1']).toEqual(
      createEmptyRichText(),
    );
    // …but the reference-free budget still mapped.
    const targetBudget = targetSections['tpl-a'].budgetData as unknown as {
      categories: { fields: { value: number | null }[] }[];
    };
    expect(targetBudget.categories[0].fields[0].value).toBe(42);
  });

  it('keeps the materialized seed row when the source table has no rows', () => {
    const sourceSections = {
      section1: {
        keyProcessesTable: table('Key Processes', 'keyProcesses', []),
        templateSectionUid: null,
      },
      section2: {
        table: table('Custom Col', 'legacyCol', []),
        templateSectionUid: null,
      },
    };
    const sourceRef: TStructureReference = new Map([
      ['section1', ref()],
      ['section2', ref({ tableKind: 'table' })],
    ]);
    const seededRow = { 'col-uid-1': createEmptyRichText() };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        keyProcessesTable: table('Key Processes', 'col-uid-1', [seededRow]),
      }),
      'tpl-b': targetSection('tpl-b', 1, {
        table: table('Custom Col', 'col-uid-2', [
          { 'col-uid-2': createEmptyRichText() },
        ]),
      }),
    };
    const targetRef: TStructureReference = new Map([
      ['tpl-a', ref()],
      ['tpl-b', ref({ tableKind: 'table' })],
    ]);

    mapCopiedPlanData(
      mapInput({ targetSections, targetRef, sourceSections, sourceRef }),
    );

    expect(targetSections['tpl-a'].keyProcessesTable?.data).toEqual([
      seededRow,
    ]);
    expect(targetSections['tpl-b'].table?.data).toHaveLength(1);
  });
});

// AOP-6971: `table` and `tables[0]` are two views of the same logical table, so
// a positional copy must land on both or the plan shows different data
// depending on which field the reader picks.
describe('mapCopiedPlanData — section tables[]', () => {
  const sectionTable = (
    accessorKey: string,
    rows: Record<string, unknown>[],
  ) => ({
    uid: 'tbl-1',
    label: 'Mandatory Table',
    required: true,
    kind: 'table' as const,
    columns: [{ header: 'custom col', accessorKey }],
    data: rows,
  });

  it('copies rows onto the tables[] entry, preserving label/required/kind', () => {
    const sourceSections = {
      section1: {
        table: table('custom col', 'legacy-col', [
          { 'legacy-col': richText('copied cell') },
        ]),
        order: null,
        templateSectionUid: null,
      },
    };
    const sourceRef: TStructureReference = new Map([
      ['section1', ref({ tableKind: 'table' })],
    ]);

    // A freshly materialized target carries `tables[]` only — the legacy single
    // field is no longer written (AOP-6971).
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        tables: [
          sectionTable('col-uid-1', [{ 'col-uid-1': createEmptyRichText() }]),
        ],
      }),
    };
    const targetRef: TStructureReference = new Map([
      ['tpl-a', ref({ tableKind: 'table' })],
    ]);

    mapCopiedPlanData(
      mapInput({ targetSections, targetRef, sourceSections, sourceRef }),
    );

    const [first] = targetSections['tpl-a'].tables ?? [];
    // A legacy source (single `table`) still copies into a current target.
    expect(first.data[0]['col-uid-1']).toEqual(richText('copied cell'));
    // The target template owns the table's identity; only rows move.
    expect(first).toMatchObject({
      uid: 'tbl-1',
      label: 'Mandatory Table',
      required: true,
      kind: 'table',
    });
  });

  it('pairs several tables per section in order', () => {
    const sourceSections = {
      section1: {
        tables: [
          {
            ...sectionTable('s-1', [{ 's-1': richText('first') }]),
            uid: 's-a',
          },
          {
            ...sectionTable('s-2', [{ 's-2': richText('second') }]),
            uid: 's-b',
          },
        ],
        order: null,
        templateSectionUid: null,
      },
    };
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        tables: [
          {
            ...sectionTable('t-1', [{ 't-1': createEmptyRichText() }]),
            uid: 'x',
          },
          {
            ...sectionTable('t-2', [{ 't-2': createEmptyRichText() }]),
            uid: 'y',
          },
        ],
      }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map([['tpl-a', ref({ tableKind: 'table' })]]),
        sourceSections,
        sourceRef: new Map([['section1', ref({ tableKind: 'table' })]]),
      }),
    );

    // Second table's rows land on the second table — not merged into the first.
    const tables = targetSections['tpl-a'].tables ?? [];
    expect(tables[0].data[0]['t-1']).toEqual(richText('first'));
    expect(tables[1].data[0]['t-2']).toEqual(richText('second'));
  });

  it('leaves tables[] alone when nothing was copied', () => {
    const targetSections = {
      'tpl-a': targetSection('tpl-a', 0, {
        table: table('custom col', 'col-uid-1', [
          { 'col-uid-1': createEmptyRichText() },
        ]),
        tables: [
          sectionTable('col-uid-1', [{ 'col-uid-1': createEmptyRichText() }]),
        ],
      }),
    };

    mapCopiedPlanData(
      mapInput({
        targetSections,
        targetRef: new Map([['tpl-a', ref({ tableKind: 'table' })]]),
        // Source section carries no table at all → no positional pair.
        sourceSections: {
          section1: { content: [], order: null, templateSectionUid: null },
        },
        sourceRef: new Map([['section1', ref()]]),
      }),
    );

    expect(targetSections['tpl-a'].tables?.[0].data[0]['col-uid-1']).toEqual(
      createEmptyRichText(),
    );
  });
});
