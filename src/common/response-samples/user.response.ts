import { HttpStatus } from '@nestjs/common';
import { CONTENT_ERROR_VOCABULARY } from '@common/error-vocabularies/content.error.vocabulary';

export const uploadUsersFromCSVResponse: {
  status: number;
  description: string;
  schema: {
    example: {
      success: boolean;
      duplicateEmails: string[];
      usersAdded: number;
    };
  };
} = {
  status: 200,
  description: 'Upload users from csv',
  schema: {
    example: {
      success: true,
      duplicateEmails: [],
      usersAdded: 10,
    },
  },
};

export const invalidFileTypeResponse = {
  status: HttpStatus.BAD_REQUEST,
  description: 'BadRequest',
  schema: {
    example: {
      statusCode: HttpStatus.BAD_REQUEST,
      message: CONTENT_ERROR_VOCABULARY.INVALID_FILE_TYPE.message,
      error: 'BadRequest',
    },
  },
};
