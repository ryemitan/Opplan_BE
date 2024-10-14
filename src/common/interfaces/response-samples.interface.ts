export interface IBaseResponseSample {
  status: number;
  description: string;
  schema?: {
    example: object;
  };
}
