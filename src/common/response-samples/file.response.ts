export const getUsersBulkUploadTemplateResponse = {
  status: 200,
  description: 'CSV file successfully retrieved and returned.',
  content: {
    'text/csv': {
      schema: {
        type: 'string',
        format: 'binary',
      },
    },
  },
};

export const getUsersBulkUploadTemplateSummary = {
  summary: 'Download CSV file from S3',
};

export const getUsersBulkUploadTemplateNotFoundResponse = {
  status: 404,
  description: 'File not found',
};
