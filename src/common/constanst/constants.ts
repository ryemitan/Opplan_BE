export const MAX_FILE_SIZE_MB_FOR_USERS_UPLOAD_FOM_CSV = 10;

export const TEN_MEGA_BYTES_IN_BYTES =
  MAX_FILE_SIZE_MB_FOR_USERS_UPLOAD_FOM_CSV * 1024 * 1024;

export const AWS_REGION = process.env.AWS_REGION || 'eu-west-1';

export const TEMPORARY_TOKENS = new Map();

export const MAX_JSON_PAYLOAD_SIZE_MB = '10mb';
