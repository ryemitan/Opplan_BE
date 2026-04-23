export const KB = 1024;
export const MB = 1024 ** 2;
export const GB = 1024 ** 3;

export const toBytes = {
  kb: (n: number) => Math.floor(n * KB),
  mb: (n: number) => Math.floor(n * MB),
  gb: (n: number) => Math.floor(n * GB),
};

export const MAX_FILE_SIZE_MB_FOR_USERS_UPLOAD_FOM_CSV = 10;

export const TEN_MEGA_BYTES_IN_BYTES = toBytes.mb(
  MAX_FILE_SIZE_MB_FOR_USERS_UPLOAD_FOM_CSV,
);

export const AWS_REGION = process.env.AWS_REGION || 'eu-west-1';

export const MAX_JSON_PAYLOAD_SIZE_MB = '10mb';

export const ONE_HOUR_IN_SECONDS = 3600;

export const OP_PLAN_ARCHIVE_RETENTION_YEARS_DEFAULT = 5;
export const OP_PLAN_ARCHIVE_RETENTION_YEARS_MIN = 3;
