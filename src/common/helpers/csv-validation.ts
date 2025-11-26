import { plainToInstance, ClassConstructor } from 'class-transformer';
import { validate } from 'class-validator';
import * as csv from 'csv-parse';
import { BadRequestException } from '@nestjs/common';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage, memoryStorage } from 'multer';

export const hasDuplicateRecords = (recordsArray: string[]): boolean => {
  const emailSet = new Set(recordsArray);
  return emailSet.size !== recordsArray.length;
};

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
    } else if (file?.size > maxFileSizeMb * 1024 * 1024) {
      cb(
        new BadRequestException(CONTENT_ERROR_VOCABULARY.MAX_FILE_SIZE_REACHED),
        false,
      );
    }
    cb(null, true);
  };

  return {
    storage: useDisk ? diskStorage({}) : memoryStorage(),
    limits: { files: 1, fileSize: maxFileSizeMb * 1024 * 1024 },
    fileFilter,
  };
}
