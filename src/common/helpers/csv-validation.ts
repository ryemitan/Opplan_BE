import { plainToInstance, ClassConstructor } from 'class-transformer';
import { validate } from 'class-validator';
import * as csv from 'csv-parse';
import { parse as csvParse } from 'csv-parse/sync';
import { BadRequestException } from '@nestjs/common';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage, memoryStorage } from 'multer';
import { stringify } from 'csv-stringify/sync';
import { toBytes } from '@common/constanst/constants';
import { CsvBuildOpts, RowValidation } from '@common/types/csv.types';

export const hasDuplicateRecords = (recordsArray: string[]): boolean => {
  const emailSet = new Set(recordsArray);
  return emailSet.size !== recordsArray.length;
};

// @TODO: Should be refactored and deprecated in favor of new helpers
export const validateFileRow = async <T extends object>(
  rowData: T,
  dtoClass: ClassConstructor<T>,
): Promise<string[]> => {
  const errors: string[] = [];
  const csvDto = plainToInstance(dtoClass, rowData);
  const validationErrors = await validate(csvDto);
  if (validationErrors.length > 0) {
    validationErrors.forEach((error) => {
      const { property, constraints } = error;
      const errorMessage = `${property}: ${Object.values(constraints).join(', ')}`;
      errors.push(errorMessage);
    });
  }
  return errors;
};

// @TODO: Should be refactored and deprecated in favor of new helpers
export const validateCsvData = async <T extends object>(
  file: Express.Multer.File,
  dtoClass: ClassConstructor<T>,
): Promise<void> => {
  if (!file || !file.buffer) {
    throw new BadRequestException(CONTENT_ERROR_VOCABULARY.NO_FILE_PROVIDED);
  }

  const csvContent = file.buffer;
  const parsedData: T[] = await new Promise((resolve, reject) => {
    csv.parse(
      csvContent,
      {
        columns: true,
        relax_quotes: true,
        skip_empty_lines: true,
        relax_column_count: true,
        cast: true,
        delimiter: ',',
      },
      (err, records) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(records);
      },
    );
  });

  if (!parsedData || !parsedData.length) {
    throw new BadRequestException(CONTENT_ERROR_VOCABULARY.EMPTY_FILE_PROVIDED);
  }

  for (const [index, rowData] of parsedData.entries()) {
    if (rowData['Role'] || !rowData['Role']?.length) {
      delete rowData['Role'];
    }

    const validationErrors = await validateFileRow(rowData, dtoClass);
    if (validationErrors.length) {
      throw new BadRequestException(
        validationErrors[0]
          ? validationErrors[0]
          : `File rows validation failed at row: ${index + 1}`,
      );
    }
  }
};

export function buildCsvMulterOptions(opts?: {
  maxFileSizeMb?: number;
  useDisk?: boolean;
}): MulterOptions {
  const { maxFileSizeMb = 10, useDisk = false } = opts || {};
  const allowed = ['text/csv'];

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

// new parsing helpers
export function parseCsvToRows(buf: Buffer): {
  records: Record<string, string>[];
  headers: string[];
} {
  const records = csvParse(buf, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
    cast: false,
    trim: true,
  }) as Record<string, string>[];
  const headers = records.length > 0 ? Object.keys(records[0]) : [];

  return { records, headers };
}

export async function validateCsvRows<T extends object>(
  records: Record<string, string>[],
  DtoClass: ClassConstructor<T>,
  validatorOptions = { whitelist: true, forbidNonWhitelisted: true },
): Promise<RowValidation<T>[]> {
  const out: RowValidation<T>[] = [];

  for (const raw of records) {
    const dto = plainToInstance(DtoClass, raw, {
      enableImplicitConversion: false,
    });
    const errors = await validate(dto, validatorOptions);
    if (errors.length) {
      out.push({
        raw,
        errors: errors.flatMap((e) =>
          Object.values(e.constraints || {}).map(
            (msg) => `${e.property}: ${msg}`,
          ),
        ),
      });
    } else {
      out.push({
        raw,
        dto,
        errors: [],
      });
    }
  }
  return out;
}

export function buildErrorCsv(
  rows: RowValidation<any>[],
  headers: string[],
  errorColumnName = 'errors',
) {
  const h = [...headers, errorColumnName];
  const data = rows.map((r) => {
    const row: Record<string, string> = {};
    for (const key of headers) row[key] = r.raw[key] ?? '';
    row[errorColumnName] = r.errors.join(' | ');
    return row;
  });
  return stringify(data, { header: true, columns: h });
}

export function buildCsvBuffer<T extends Record<string, unknown>>(
  rows: T[],
  opts: CsvBuildOpts = {},
): Buffer {
  const {
    columns,
    addBom = true,
    recordDelimiter = 'windows',
    header = true,
  } = opts;

  const cols =
    columns && columns.length
      ? columns
      : rows.length
        ? (Object.keys(rows[0]) as Array<keyof T>)
        : [];

  const csv = stringify(rows, {
    header,
    columns: cols as any, // csv-stringify accepts strings; keyof is compatible
    record_delimiter: recordDelimiter,
  });

  return Buffer.from((addBom ? '\uFEFF' : '') + csv, 'utf8');
}
