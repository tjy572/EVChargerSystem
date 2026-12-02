const malaysiaTimeZone = 'Asia/Kuala_Lumpur';

export function formatMalaysiaDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';

  return date.toLocaleString('en-MY', {
    timeZone: malaysiaTimeZone,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatMalaysiaCalendarDate(value: Date | number, options: Intl.DateTimeFormatOptions): string {
  const date = typeof value === 'number' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return 'Date unavailable';

  return date.toLocaleDateString('en-MY', { ...options, timeZone: malaysiaTimeZone });
}
