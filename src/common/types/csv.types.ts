export type RowValidation<T> = {
  raw: Record<string, string>;
  dto?: T;
  errors: string[];
};

export type CsvBuildOpts = {
  /** ordered list of columns; if omitted, columns are derived from first row's keys */
  columns?: readonly (string | number | symbol)[];
  /** include UTF-8 BOM for Excel compatibility (default: true) */
  addBom?: boolean;
  /** 'windows' => \r\n for Excel (default: 'windows') */
  recordDelimiter?: 'windows' | 'unix' | 'mac' | 'ascii';
  /** include header row (default: true) */
  header?: boolean;
};
