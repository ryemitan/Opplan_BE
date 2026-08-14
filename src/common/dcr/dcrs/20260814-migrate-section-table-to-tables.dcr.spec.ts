import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { buildTableEntry } from './20260814-migrate-section-table-to-tables.dcr';

/**
 * AOP-6971 follow-up: the surviving single `table` is carried into `tables[]`
 * so no reader needs the legacy field. `uid`/`columns`/`data` move verbatim;
 * only `kind`, `label` and `required` are derived, across three generations of
 * document — that resolution is the whole risk of the migration.
 */
describe('buildTableEntry (AOP-6971 table → tables[] DCR)', () => {
  const legacyRisksTable = () => ({
    uid: 'materialized-uuid',
    columns: [
      { header: 'Risks', accessorKey: 'risks' },
      { header: 'Mitigants', accessorKey: 'mitigants' },
    ],
    data: [{ uid: 'row-1', risks: { root: {} }, mitigants: { root: {} } }],
  });

  const templateSection = (item: Record<string, unknown>) => ({
    uid: 'sec-tables',
    items: [item],
  });

  const tableItem = (overrides: Record<string, unknown> = {}) => ({
    uid: 'tbl-1',
    type: ETemplateItemType.TABLE,
    label: 'Priorities Breakdown',
    required: true,
    columns: [{ uid: 'risks' }, { uid: 'mitigants' }],
    ...overrides,
  });

  it('carries uid, columns and rows across verbatim', () => {
    const section = { table: legacyRisksTable() };

    const entry = buildTableEntry(section, 'section8', null);

    expect(entry?.uid).toBe('materialized-uuid');
    expect(entry?.columns).toEqual(section.table.columns);
    expect(entry?.data).toEqual(section.table.data);
  });

  it('takes kind, label and required from the matching template element', () => {
    const entry = buildTableEntry(
      { table: legacyRisksTable(), templateSectionUid: 'sec-tables' },
      'sec-tables',
      templateSection(tableItem()),
    );

    expect(entry).toMatchObject({
      kind: 'table',
      label: 'Priorities Breakdown',
      required: true,
    });
  });

  it('matches the template element by columns, not by uid', () => {
    // The stored table's uid is a materialization-time UUID, so a uid-based
    // match would silently fall through to the weaker heuristics.
    const entry = buildTableEntry(
      { table: legacyRisksTable(), templateSectionUid: 'sec-tables' },
      'sec-tables',
      templateSection(
        tableItem({ type: ETemplateItemType.RISKS_MITIGANTS_TABLE }),
      ),
    );

    expect(entry?.kind).toBe('risksMitigants');
  });

  it('falls back to the frozen legacy structure for a legacy plan', () => {
    // `section8` is the Risks & Mitigants table of every pre-template plan, and
    // the positional rules make it mandatory.
    const entry = buildTableEntry(
      { table: legacyRisksTable() },
      'section8',
      null,
    );

    expect(entry).toMatchObject({ kind: 'risksMitigants', required: true });
    expect(entry).not.toHaveProperty('label');
  });

  it('treats an unknown template-era section as a plain table', () => {
    const entry = buildTableEntry(
      { table: legacyRisksTable(), requiredParts: [] },
      'sec-unknown',
      null,
    );

    expect(entry).toMatchObject({ kind: 'table', required: false });
  });

  it('falls back to requiredParts when there is no template and no legacy key', () => {
    const risks = buildTableEntry(
      {
        table: legacyRisksTable(),
        requiredParts: [ETemplateItemType.RISKS_MITIGANTS_TABLE],
      },
      'sec-unknown',
      null,
    );
    expect(risks).toMatchObject({ kind: 'risksMitigants', required: true });

    const plain = buildTableEntry(
      { table: legacyRisksTable(), requiredParts: [ETemplateItemType.TABLE] },
      'sec-unknown',
      null,
    );
    expect(plain).toMatchObject({ kind: 'table', required: true });
  });

  it('trusts the template element over requiredParts', () => {
    // `requiredParts` is a section-level list of types; the element itself is
    // authoritative for its own flag.
    const entry = buildTableEntry(
      {
        table: legacyRisksTable(),
        templateSectionUid: 'sec-tables',
        requiredParts: [ETemplateItemType.TABLE],
      },
      'sec-tables',
      templateSection(tableItem({ required: false })),
    );

    expect(entry?.required).toBe(false);
  });

  it('omits a label the admin never set', () => {
    const entry = buildTableEntry(
      { table: legacyRisksTable(), templateSectionUid: 'sec-tables' },
      'sec-tables',
      templateSection(tableItem({ label: '   ' })),
    );

    expect(entry).not.toHaveProperty('label');
  });

  it('is a no-op when the section already carries tables[]', () => {
    const entry = buildTableEntry(
      {
        table: legacyRisksTable(),
        tables: [
          { uid: 'x', required: false, kind: 'table', columns: [], data: [] },
        ],
      },
      'section8',
      null,
    );

    expect(entry).toBeNull();
  });

  it('is a no-op for a section that never had a table', () => {
    expect(buildTableEntry({}, 'section1', null)).toBeNull();
    expect(buildTableEntry({ tables: [] }, 'section1', null)).toBeNull();
  });
});
