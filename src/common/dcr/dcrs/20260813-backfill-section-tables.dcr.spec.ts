import { createEmptyRichText } from '@common/helpers/op.helper';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { buildBackfilledSectionTables } from './20260813-backfill-section-tables.dcr';

/**
 * AOP-6971: the DCR rebuilds `tables[]` from the plan's own template while
 * preserving the rows of the one table that survived materialization. These
 * cover the decision table — the whole risk of the migration.
 */
describe('buildBackfilledSectionTables (AOP-6971 DCR)', () => {
  const tableItem = (
    uid: string,
    columnUid: string,
    overrides: Record<string, unknown> = {},
  ) => ({
    uid,
    type: ETemplateItemType.TABLE,
    order: 1,
    required: false,
    visibleForSubsidiary: false,
    columns: [{ uid: columnUid, label: `${columnUid} label` }],
    ...overrides,
  });

  /** Template section holding an optional table then a mandatory one. */
  const templateSection = (items: Record<string, unknown>[] = []) => ({
    uid: 'sec-tables',
    items: items.length
      ? items
      : [
          tableItem('tbl-optional', 'c-opt', {
            order: 1,
            label: 'Optional Table',
          }),
          tableItem('tbl-mandatory', 'c-req', {
            order: 2,
            label: 'Mandatory Table',
            required: true,
          }),
        ],
  });

  const filledCell = () => ({ root: { children: [{ text: 'typed' }] } });

  /**
   * The broken plan shape: the LAST table won the overwrite, so the surviving
   * `table` carries the mandatory table's columns and the user's rows.
   */
  const brokenSection = () => ({
    title: 'Tables',
    templateSectionUid: 'sec-tables',
    table: {
      uid: 'materialized-uuid',
      columns: [{ header: 'c-req label', accessorKey: 'c-req' }],
      data: [{ uid: 'row-1', 'c-req': filledCell() }],
    },
  });

  it('restores every table in template order', () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      templateSection(),
      false,
    );

    expect(result?.tables.map((table) => table.label)).toEqual([
      'Optional Table',
      'Mandatory Table',
    ]);
    expect(result?.tables.map((table) => table.required)).toEqual([
      false,
      true,
    ]);
    expect(result?.tables.map((table) => table.kind)).toEqual([
      'table',
      'table',
    ]);
    expect(
      result?.tables.map((table) =>
        table.columns.map((column) => column.accessorKey),
      ),
    ).toEqual([['c-opt'], ['c-req']]);
  });

  it("keeps the surviving table's rows and uid, not just its columns", () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      templateSection(),
      false,
    );

    expect(result?.matchedExistingTable).toBe(true);
    // Matched by columns — the survivor here is the SECOND table, so a
    // first-wins assumption would silently discard the user's rows.
    const survivor = result?.tables[1];
    expect(survivor?.data).toEqual([{ uid: 'row-1', 'c-req': filledCell() }]);
    expect(survivor?.uid).toBe('materialized-uuid');
  });

  it('seeds the tables that were lost with one empty row', () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      templateSection(),
      false,
    );

    expect(result?.tables[0].uid).toBe('tbl-optional');
    expect(result?.tables[0].data).toEqual([
      { 'c-opt': createEmptyRichText() },
    ]);
  });

  it('is a no-op when the section already carries tables', () => {
    const section = {
      ...brokenSection(),
      tables: [
        {
          uid: 'tbl-optional',
          required: false,
          kind: 'table' as const,
          columns: [],
          data: [],
        },
      ],
    };

    expect(
      buildBackfilledSectionTables(section, templateSection(), false),
    ).toBeNull();
  });

  it('is a no-op for a single-table section — nothing was ever lost', () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      templateSection([tableItem('tbl-only', 'c-req')]),
      false,
    );

    expect(result).toBeNull();
  });

  it('is a no-op when the template section holds no tables at all', () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      { uid: 'sec-tables', items: [] },
      false,
    );

    expect(result).toBeNull();
  });

  it('tags a Risks & Mitigants element by kind', () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      templateSection([
        tableItem('tbl-plain', 'c-1', { order: 1, label: 'Plain' }),
        tableItem('tbl-risks', 'c-req', {
          order: 2,
          label: 'Risks',
          type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
        }),
      ]),
      false,
    );

    expect(result?.tables.map((table) => table.kind)).toEqual([
      'table',
      'risksMitigants',
    ]);
  });

  it('applies the subsidiary visibility filter materialization used', () => {
    const items = [
      tableItem('tbl-hidden', 'c-1', { order: 1, label: 'Hidden' }),
      tableItem('tbl-visible-a', 'c-2', {
        order: 2,
        label: 'Visible A',
        visibleForSubsidiary: true,
      }),
      tableItem('tbl-visible-b', 'c-req', {
        order: 3,
        label: 'Visible B',
        visibleForSubsidiary: true,
      }),
    ];

    const subsidiary = buildBackfilledSectionTables(
      brokenSection(),
      templateSection(items),
      true,
    );
    expect(subsidiary?.tables.map((table) => table.uid)).toEqual([
      'tbl-visible-a',
      'materialized-uuid',
    ]);

    // The same template on a Department plan keeps all three.
    const department = buildBackfilledSectionTables(
      brokenSection(),
      templateSection(items),
      false,
    );
    expect(department?.tables).toHaveLength(3);
  });

  it('drops to two visible tables and no-ops when a subsidiary sees only one', () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      templateSection([
        tableItem('tbl-hidden', 'c-1', { order: 1 }),
        tableItem('tbl-visible', 'c-req', {
          order: 2,
          visibleForSubsidiary: true,
        }),
      ]),
      true,
    );

    expect(result).toBeNull();
  });

  it('omits a label the admin never set rather than defaulting it', () => {
    const result = buildBackfilledSectionTables(
      brokenSection(),
      templateSection([
        tableItem('tbl-a', 'c-1', { order: 1, label: '   ' }),
        tableItem('tbl-b', 'c-req', { order: 2 }),
      ]),
      false,
    );

    expect(result?.tables[0]).not.toHaveProperty('label');
    expect(result?.tables[1]).not.toHaveProperty('label');
  });

  it('flags a surviving table that matches no template element', () => {
    // The template's columns were edited after the plan was created, so the
    // surviving rows cannot be placed — every table is seeded empty and the
    // caller logs it for manual review rather than guessing.
    const result = buildBackfilledSectionTables(
      {
        ...brokenSection(),
        table: {
          uid: 'materialized-uuid',
          columns: [{ header: 'gone', accessorKey: 'c-removed' }],
          data: [{ uid: 'row-1', 'c-removed': filledCell() }],
        },
      },
      templateSection(),
      false,
    );

    expect(result?.matchedExistingTable).toBe(false);
    expect(result?.tables.map((table) => table.data)).toEqual([
      [{ 'c-opt': createEmptyRichText() }],
      [{ 'c-req': createEmptyRichText() }],
    ]);
  });

  it('handles a section that never had a table field', () => {
    const result = buildBackfilledSectionTables(
      { title: 'Tables', templateSectionUid: 'sec-tables' },
      templateSection(),
      false,
    );

    expect(result?.matchedExistingTable).toBe(false);
    expect(result?.tables).toHaveLength(2);
  });
});
