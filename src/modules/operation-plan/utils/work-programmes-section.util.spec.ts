import {
  buildWorkProgrammesSection,
  WorkProgrammeInput,
} from './work-programmes-section.util';

const inputs = (count: number): WorkProgrammeInput[] =>
  Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `WP ${i + 1}` }));

describe('buildWorkProgrammesSection', () => {
  it('builds twelve work programmes with the pillar-4 funding table', () => {
    const rows = buildWorkProgrammesSection(inputs(12));

    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);

    // Only the 4th programme (index 3, Pillar 4) carries a funding-strategies table.
    rows.forEach((row, index) => {
      expect(row.strategicTable).toBeDefined();
      expect(row.newProductsTable).toBeDefined();
      if (index === 3) {
        expect(row.fundingStrategiesTable).toBeDefined();
        expect(row.strategicTableTitle).toBe(
          'Strategic Initiatives, Activities, Funding strategies, Equity mobilisation plan',
        );
      } else {
        expect(row.fundingStrategiesTable).toBeUndefined();
        expect(row.strategicTableTitle).toBe(
          'Strategic Initiatives and Activities',
        );
      }
    });
  });

  it('carries the id and name from each work programme input', () => {
    const rows = buildWorkProgrammesSection(inputs(12));

    expect(rows[0]).toMatchObject({ id: 1, name: 'WP 1' });
    expect(rows[11]).toMatchObject({ id: 12, name: 'WP 12' });
  });

  it('uses only the first twelve programmes when more are supplied', () => {
    const rows = buildWorkProgrammesSection(inputs(15));

    expect(rows).toHaveLength(12);
    expect(rows[rows.length - 1].id).toBe(12);
  });
});
