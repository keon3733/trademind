/**
 * Trading session classification by UTC hour. Boundaries are a simple, documented
 * convention (not exchange hours) and are used only when a trade has no session set.
 *   Asia 00-07, London 07-13, New York 13-21, Off-hours 21-24
 */
export function sessionOf(iso: string): string {
  const h = new Date(iso).getUTCHours();
  if (h < 7) return 'Asia';
  if (h < 13) return 'London';
  if (h < 21) return 'New York';
  return 'Off-hours';
}

export const dayKey = (iso: string) => iso.slice(0, 10);

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekday = (iso: string) => WEEKDAYS[new Date(iso).getUTCDay()];
