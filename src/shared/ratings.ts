import type { Booking, Review } from '../types';

/** Reviews open once the grower has paid and the rental has started. */
export const REVIEWABLE: Booking['status'][] = ['active', 'completed'];

/** Average of visible reviews about one space or grower, to one decimal. */
export function summarize(reviews: Review[], about: Review['about'], toId: string) {
  const mine = reviews.filter((r) => r.about === about && r.toId === toId && !r.hidden);
  const rating = mine.length ? Math.round((mine.reduce((a, r) => a + r.stars, 0) / mine.length) * 10) / 10 : 0;
  return { rating, reviews: mine.length };
}

/** End of a rental: start date plus its months. */
export function rentalEnd(b: Pick<Booking, 'start' | 'months'>) {
  const d = new Date(b.start);
  d.setMonth(d.getMonth() + b.months);
  return d;
}
