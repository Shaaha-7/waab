import { useState } from 'react';
import { Star } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store';
import { REVIEWABLE } from '../shared/ratings';
import type { Booking, Review } from '../types';
import { Avatar, Modal, useToast } from './ui';

/** Read-only stars, e.g. 4.5 → four full and one half. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${value.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className="star-slot" style={{ width: size, height: size }}>
          <Star size={size} className="star-bg" />
          <span className="star-fill" style={{ width: `${Math.max(0, Math.min(1, value - i + 1)) * 100}%` }}><Star size={size} fill="currentColor" /></span>
        </span>
      ))}
    </span>
  );
}

/** "★ 4.7 (12)", or "New" when nobody has reviewed yet. */
export function RatingBadge({ rating, count }: { rating: number; count?: number }) {
  const { t, num } = useI18n();
  if (!count) return <span className="rating-badge new">{t('newListing')}</span>;
  return <span className="rating-badge"><Star size={12} fill="currentColor" />{rating.toFixed(1)}<small>({num(count)})</small></span>;
}

function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { t } = useI18n();
  const [hover, setHover] = useState(0);
  return (
    <div className="star-picker" role="radiogroup" aria-label={t('yourRating')} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} / 5`}
          className={(hover || value) >= n ? 'on' : ''} onMouseEnter={() => setHover(n)} onClick={() => onChange(n)}>
          <Star size={30} fill="currentColor" />
        </button>
      ))}
    </div>
  );
}

export function ReviewList({ reviews, empty }: { reviews: Review[]; empty?: boolean }) {
  const { t, date } = useI18n();
  const { db } = useStore();
  if (!reviews.length) return empty ? <p className="muted">{t('noReviews')}</p> : null;
  return (
    <ul className="review-list">
      {reviews.map((r) => {
        const who = db.users.find((u) => u.id === r.fromId);
        return (
          <li key={r.id} className={r.hidden ? 'is-hidden' : ''}>
            <Avatar name={who?.name ?? '?'} hue={r.about === 'space' ? 95 : 40} size={34} />
            <div>
              <div className="rv-head"><b>{who?.name ?? '—'}</b><Stars value={r.stars} size={13} /><small className="muted">{date(r.date)}</small>{r.hidden && <span className="tag">{t('hiddenTag')}</span>}</div>
              {r.comment && <p>{r.comment}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Whether the signed-in user can still review this booking (and about whom). */
export function useCanReview(b: Booking) {
  const { db, me } = useStore();
  if (!me || !REVIEWABLE.includes(b.status)) return false;
  const about = me.role === 'grower' ? 'space' : 'grower';
  if ((about === 'space' ? b.growerId : b.ownerId) !== me.id) return false;
  return !db.reviews.some((r) => r.bookingId === b.id && r.about === about);
}

export function ReviewButton({ booking }: { booking: Booking }) {
  const { t } = useI18n();
  const { me, db } = useStore();
  const can = useCanReview(booking);
  const [open, setOpen] = useState(false);
  const about = me?.role === 'grower' ? 'space' : 'grower';
  const done = db.reviews.find((r) => r.bookingId === booking.id && r.about === about && r.fromId === me?.id);
  if (done) return <span className="reviewed"><Stars value={done.stars} size={12} /> {t('reviewed')}</span>;
  if (!can) return null;
  return (
    <>
      <button className="btn ghost small" onClick={() => setOpen(true)}><Star size={15} />{about === 'space' ? t('rateSpace') : t('rateGrower')}</button>
      <ReviewModal open={open} onClose={() => setOpen(false)} booking={booking} about={about} />
    </>
  );
}

function ReviewModal({ open, onClose, booking, about }: { open: boolean; onClose: () => void; booking: Booking; about: Review['about'] }) {
  const { t, L } = useI18n();
  const { db, actions } = useStore();
  const toast = useToast();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const target = about === 'space'
    ? L(db.spaces.find((s) => s.id === booking.spaceId)?.name ?? { ar: '', en: '' })
    : db.users.find((u) => u.id === booking.growerId)?.name;
  const submit = async () => {
    setBusy(true);
    const ok = await actions.review(booking.id, stars, comment);
    setBusy(false);
    if (ok) { toast(t('reviewThanks')); onClose(); }
  };
  return (
    <Modal open={open} onClose={onClose} title={about === 'space' ? t('rateSpace') : t('rateGrower')}>
      <p className="muted">{target} · <span dir="ltr">{booking.id}</span></p>
      <StarPicker value={stars} onChange={setStars} />
      <label className="fld"><span className="fld-l">{t('reviewComment')}</span>
        <textarea rows={4} maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} />
      </label>
      <button className={`btn gold big full ${busy ? 'loading' : ''}`} disabled={!stars || busy} onClick={submit}>{t('postReview')}</button>
    </Modal>
  );
}
