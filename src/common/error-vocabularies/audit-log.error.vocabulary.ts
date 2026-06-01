import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const AUDIT_LOG_ERROR_VOCABULARY = {
  AUDIT_LOG_EXPORT_FAILED: {
    error_code: 207,
    message: 'Unable to export audit logs. Please try again later.',
  },
  AUDIT_LOG_EXPORT_GENERATION_FAILED: {
    error_code: 208,
    message: 'Unable to generate the export file. Please try again later.',
  },
  AUDIT_LOG_EXPORT_NO_DATA: {
    error_code: 209,
    message: 'No audit logs match the selected filters.',
  },
  AUDIT_LOG_NOT_FOUND: {
    error_code: 210,
    message: 'Audit log not found.',
  },
  AUDIT_LOG_EXPORT_PDF_TOO_LARGE: {
    error_code: 211,
    message:
      'Too many audit logs to export as PDF (5000 rows max). Please apply filters or export as Excel/CSV.',
  },
} as const satisfies IErrorVocabulary;
