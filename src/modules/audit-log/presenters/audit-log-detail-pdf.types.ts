export type TDetailPdfRow = { label: string; value: string };

export type TDetailPdfSection = {
  title?: string;
  rows?: TDetailPdfRow[];
  table?: { headers: string[]; rows: string[][] };
};
