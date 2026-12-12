import type { Booking } from './types';

export const endOf = (b: Booking) => { const d = new Date(b.start); d.setMonth(d.getMonth() + b.months); return d; };

/** Last n calendar months, oldest first. */
export function lastMonths(n: number) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const s = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    const e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
    return { s, e };
  });
}

export const monthLabel = (d: Date, lang: 'ar' | 'en') => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-AE', { month: 'short' }).format(d);

/** Rent earned in a month by bookings that were running (paid) then. */
export function rentIn(bookings: Booking[], s: Date, e: Date) {
  return bookings
    .filter((b) => ['active', 'completed'].includes(b.status) && new Date(b.start) < e && endOf(b) > s)
    .reduce((a, b) => a + b.monthly, 0);
}

export function toCSV(rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = 'waab-export.csv'; a.click();
  URL.revokeObjectURL(url);
}
