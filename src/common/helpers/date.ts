export const getCurrentDateStr = (): string => {
  const date = new Date();
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}.${month}.${year}`;
};

export const getIsoDate30DaysAgo = (): string => {
  const date = new Date();
  date.setDate(date.getDate() - 30);
  return date.toISOString();
};

export const toReadableDate = (
  iso: string,
  tz: string = 'UTC',
  locale = 'en-US',
): string => {
  return new Date(iso).toLocaleString(locale, { timeZone: tz, hour12: false });
};
