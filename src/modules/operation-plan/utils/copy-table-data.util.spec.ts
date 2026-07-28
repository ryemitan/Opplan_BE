import { Table } from '@common/database/schemas/table.schema';
import { createEmptyRichText } from '@common/helpers/op.helper';
import {
  copyTableData,
  normalizeLabel,
} from '@modules/operation-plan/utils/copy-table-data.util';

const richText = (text: string): object => ({
  root: { children: [{ text }] },
});

/** A template-era target table: headers = template column labels, accessors = column uids. */
const makeTargetTable = (): Table => ({
  uid: 'target-table-uid',
  columns: [
    { header: 'Key Processes', accessorKey: 'col-uid-1' },
    { header: 'Deliverables', accessorKey: 'col-uid-2' },
    { header: 'Target Only', accessorKey: 'col-uid-3' },
  ],
  data: [
    {
      'col-uid-1': createEmptyRichText(),
      'col-uid-2': createEmptyRichText(),
      'col-uid-3': createEmptyRichText(),
    },
  ],
});

/** A legacy-era source table: headers with different casing/whitespace, camelCase accessors. */
const makeSourceTable = (): Table => ({
  columns: [
    { header: '  key processes ', accessorKey: 'keyProcesses' },
    { header: 'DELIVERABLES', accessorKey: 'deliverables' },
    { header: 'Source Only', accessorKey: 'sourceOnly' },
  ],
  data: [
    {
      uid: 'source-row-uid',
      rowId: 'legacy-row-id',
      keyProcesses: richText('process A'),
      deliverables: richText('deliverable A'),
      sourceOnly: richText('dropped A'),
    },
    {
      uid: 'source-row-uid-2',
      keyProcesses: richText('process B'),
      deliverables: richText('deliverable B'),
      sourceOnly: richText('dropped B'),
    },
  ],
});

describe('normalizeLabel', () => {
  it('lower-cases and trims the label', () => {
    expect(normalizeLabel('  Key Processes ')).toBe('key processes');
  });
});

describe('copyTableData', () => {
  it('copies row data for columns matched by header case-insensitively', () => {
    const result = copyTableData(makeSourceTable(), makeTargetTable());

    expect(result.data).toHaveLength(2);
    expect(result.data[0]['col-uid-1']).toEqual(richText('process A'));
    expect(result.data[0]['col-uid-2']).toEqual(richText('deliverable A'));
    expect(result.data[1]['col-uid-1']).toEqual(richText('process B'));
    expect(result.data[1]['col-uid-2']).toEqual(richText('deliverable B'));
  });

  it('drops unmatched source columns and leaves unmatched target columns empty', () => {
    const source = makeSourceTable();
    // Ragged row: a paired column whose key is absent from this row must be
    // seeded empty, not copied as `undefined`.
    delete source.data[1].deliverables;
    const result = copyTableData(source, makeTargetTable());

    for (const row of result.data) {
      expect(row).not.toHaveProperty('sourceOnly');
      expect(row['col-uid-3']).toEqual(createEmptyRichText());
    }
    expect(result.data[1]['col-uid-2']).toEqual(createEmptyRichText());
  });

  it('strips row uids and deep-clones cell values', () => {
    const source = makeSourceTable();
    const result = copyTableData(source, makeTargetTable());

    for (const row of result.data) {
      expect(row).not.toHaveProperty('uid');
      expect(row).not.toHaveProperty('rowId');
    }
    expect(result.data[0]['col-uid-1']).not.toBe(source.data[0].keyProcesses);
    (result.data[0]['col-uid-1'] as { root: { children: unknown[] } }).root = {
      children: [],
    };
    expect(source.data[0].keyProcesses).toEqual(richText('process A'));
  });

  it('preserves the target table structure verbatim', () => {
    const target = makeTargetTable();
    const targetColumns = target.columns;
    const result = copyTableData(makeSourceTable(), target);

    expect(result.uid).toBe('target-table-uid');
    expect(result.columns).toBe(targetColumns);
    // The input target table itself is never mutated.
    expect(target.data).toHaveLength(1);
    expect(target.data[0]['col-uid-1']).toEqual(createEmptyRichText());
  });

  it('omits the uid key when the target table has none', () => {
    const target = makeTargetTable();
    delete target.uid;
    const result = copyTableData(makeSourceTable(), target);

    expect(result).not.toHaveProperty('uid');
  });
});
