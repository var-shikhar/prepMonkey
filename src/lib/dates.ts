/** Whole days from now until a YYYY-MM-DD date (negative once it has passed). */
export function daysUntil(date: string): number {
  return Math.ceil((new Date(`${date}T00:00:00`).getTime() - Date.now()) / 86_400_000);
}

export const isPast = (iso: string) => new Date(iso).getTime() < Date.now();

/** "12 Oct 2026" for an ISO timestamp or day key, read in UTC. */
export const fmtDateUTC = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "Today", "Yesterday", "5 days ago", then a date, for a UTC day key (YYYY-MM-DD). */
export function relativeDayUTC(day: string, now = new Date()) {
  const days = Math.round((Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return fmtDateUTC(day);
}
