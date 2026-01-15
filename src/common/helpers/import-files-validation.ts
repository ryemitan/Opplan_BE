import { BadRequestException } from '@nestjs/common';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage, memoryStorage } from 'multer';
import { toBytes } from '@common/constanst/constants';
import { parseCsvToRows } from './csv-validation';
import { parseXlsxToRows } from './xlsx-validation';

export function buildSpreadsheetMulterOptions(opts?: {
  maxFileSizeMb?: number;
  useDisk?: boolean;
  allowedMimeTypes?: string[];
}): MulterOptions {
  const { maxFileSizeMb = 10, useDisk = false, allowedMimeTypes } = opts || {};
  const XLSX_TYPES = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
  ];
  const CSV_TYPES = ['text/csv'];
  const allowed = allowedMimeTypes ?? [...XLSX_TYPES, ...CSV_TYPES];

  const fileFilter: MulterOptions['fileFilter'] = (_req, file, cb) => {
    if (!allowed.includes(file.mimetype)) {
      cb(
        new BadRequestException(CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE),
        false,
      );
    } else if (file?.size > toBytes.mb(maxFileSizeMb)) {
      cb(
        new BadRequestException(CONTENT_ERROR_VOCABULARY.MAX_FILE_SIZE_REACHED),
        false,
      );
    }
    cb(null, true);
  };

  return {
    storage: useDisk ? diskStorage({}) : memoryStorage(),
    limits: { files: 1, fileSize: toBytes.mb(maxFileSizeMb) },
    fileFilter,
  };
}

export function parseSpreadsheetToRows(
  buf: Buffer,
  mimetype?: string,
  originalName?: string,
): {
  records: Record<string, string>[];
  headers: string[];
} {
  const { isCsv, isXlsx } = detectFileKind(mimetype, originalName);
  if (isCsv) return parseCsvToRows(buf);
  if (isXlsx) return parseXlsxToRows(buf);
  throw new BadRequestException(CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE);
}

export function detectFileKind(mime?: string, name?: string) {
  const m = (mime || '').toLowerCase();
  const ext = (name || '').toLowerCase().split('.').pop() || '';

  const isCsv = m === 'text/csv' || ext === 'csv';
  const isXlsx =
    m === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    m === 'application/vnd.ms-excel' ||
    ext === 'xlsx' ||
    ext === 'xls';

  return { isCsv, isXlsx };
}
