import mongoose from 'mongoose';
import { SectionSchema } from './section.schema';

/**
 * AOP-6971 contract: a section persists **every** custom table in `tables[]`
 * with its own label / required / kind, while the legacy single `table` field
 * keeps its narrower shape. Verified against in-memory models — no DB needed.
 */
describe('Section.tables[] (AOP-6971)', () => {
  const SectionModel = mongoose.model('SectionTablesSection', SectionSchema);

  const sectionTable = (overrides: Record<string, unknown> = {}) => ({
    uid: 'tbl-1',
    label: 'Mandatory Table',
    required: true,
    kind: 'table',
    columns: [{ header: 'One', accessorKey: 'c-1' }],
    data: [{ 'c-1': {} }],
    ...overrides,
  });

  // Mongoose auto-initializes every declared array path, so a section that was
  // never given tables reads back as `[]`, not `undefined`. Readers must test
  // emptiness rather than presence — guarding on presence would treat every
  // pre-`tables[]` plan as if it had opted into the new shape.
  it('reads back as an empty array, not undefined, when never set', () => {
    const section = new SectionModel({ title: 'Overview' });

    expect(section.tables).toEqual([]);
  });

  it('persists several tables in order, each with label / required / kind', () => {
    const section = new SectionModel({
      title: 'Tables',
      tables: [
        sectionTable({ uid: 'tbl-1', label: 'Optional', required: false }),
        sectionTable({
          uid: 'tbl-2',
          label: 'Risks',
          kind: 'risksMitigants',
        }),
      ],
    });

    expect(section.tables).toHaveLength(2);
    expect(section.tables?.map((table) => table.uid)).toEqual([
      'tbl-1',
      'tbl-2',
    ]);
    expect(section.tables?.map((table) => table.label)).toEqual([
      'Optional',
      'Risks',
    ]);
    expect(section.tables?.map((table) => table.required)).toEqual([
      false,
      true,
    ]);
    expect(section.tables?.map((table) => table.kind)).toEqual([
      'table',
      'risksMitigants',
    ]);
    expect(section.tables?.[0].columns[0]).toMatchObject({
      header: 'One',
      accessorKey: 'c-1',
    });
  });

  it('omits an unset label rather than defaulting it', () => {
    const section = new SectionModel({
      title: 'Tables',
      tables: [sectionTable({ label: undefined })],
    });

    expect(section.tables?.[0].label).toBeUndefined();
  });

  it('rejects an unknown kind', () => {
    const section = new SectionModel({
      title: 'Tables',
      tables: [sectionTable({ kind: 'somethingElse' })],
    });

    expect(Object.keys(section.validateSync()?.errors ?? {})).toContain(
      'tables.0.kind',
    );
  });

  it('requires a kind and a required flag on every table', () => {
    const section = new SectionModel({
      title: 'Tables',
      tables: [{ columns: [], data: [] }],
    });
    const errors = Object.keys(section.validateSync()?.errors ?? {});

    expect(errors).toContain('tables.0.kind');
    expect(errors).toContain('tables.0.required');
  });

  it('keeps the legacy `table` field to its narrower shape', () => {
    // `table` mirrors `tables[0]`, but `required`/`kind` live on the `tables[]`
    // entry alone. `label` is the exception: it is a plain `Table` field since
    // AOP-6968, because `keyProcessesTable` — also a `Table` — carries one.
    const section = new SectionModel({
      title: 'Tables',
      table: sectionTable(),
    });

    expect(section.table?.uid).toBe('tbl-1');
    expect(section.table).not.toHaveProperty('required');
    expect(section.table).not.toHaveProperty('kind');
  });
});
