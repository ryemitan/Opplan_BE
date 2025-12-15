import { RowValidation } from '@common/types/csv.types';
import * as XLSX from 'xlsx';
import { Workbook } from 'exceljs';

export function parseXlsxToRows(buf: Buffer): {
  records: Record<string, string>[];
  headers: string[];
} {
  const wb = XLSX.read(buf, {
    type: 'buffer',
    cellDates: false,
  });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return { records: [], headers: [] };

  const ws = wb.Sheets[firstSheet];
  const json = XLSX.utils.sheet_to_json<Record<string, string>>(ws, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: false,
  }) as unknown as string[][];
  if (!json.length) return { records: [], headers: [] };
  const [headerRow, ...rows] = json;

  const headers = headerRow.map((h) => String(h ?? '').trim());

  const records = rows.map((arr) => {
    const o: Record<string, string> = {};
    headers.forEach((h, i) => (o[h] = String(arr[i] ?? '').trim()));
    return o;
  });

  return { records, headers };
}

export async function buildErrorXlsx(
  rows: RowValidation<any>[],
  headers: string[],
  errorColumnName = 'errors',
): Promise<Buffer> {
  const wb = new Workbook();
  const ws = wb.addWorksheet('errors');

  const allHeaders = [...headers, errorColumnName];
  ws.addRow(allHeaders);

  // style header
  const header = ws.getRow(1);
  header.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFB0B3B2' },
    };
    cell.alignment = { vertical: 'middle' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FF999999' } },
    };
  });

  // rows
  for (const r of rows) {
    ws.addRow([
      ...headers.map((h) => String(r.raw[h] ?? '')),
      r.errors.join(' | '),
    ]);
  }
  ws.columns = allHeaders.map((_, i) => {
    let max = 10;
    ws.eachRow((row, ri) => {
      const v = String(row.getCell(i + 1).value ?? '');
      max = Math.max(max, v.length);
    });
    return { width: Math.min(Math.max(max + 2, 12), 60) };
  });

  const out = await wb.xlsx.writeBuffer();
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

export async function buildXlsxBuffer<
  T extends Record<string, string | number | null | undefined>,
>(
  rows: T[],
  columns: readonly string[],
  sheetName = 'version',
): Promise<Buffer> {
  const wb = new Workbook();
  const ws = wb.addWorksheet(sheetName);

  //header
  ws.addRow(columns as any);
  const headerRow = ws.getRow(1);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFB0B3B2' },
    };
    cell.alignment = { vertical: 'middle' };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF999999' } } };
  });

  //rows
  for (const r of rows) {
    ws.addRow(columns.map((c) => (r[c] ?? '') as any));
  }

  //autofit
  ws.columns = columns.map((_, i) => {
    let max = 10;
    ws.eachRow((row) => {
      const v = String(row.getCell(i + 1).value ?? '');
      max = Math.max(max, v.length);
    });
    return { width: Math.min(Math.max(max + 2, 12), 60) };
  });

  const out = await wb.xlsx.writeBuffer();
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}
