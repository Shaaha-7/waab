import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Advisor, Article, CropLog, DB, Notice, Payment, Role, Space, User } from './types';
import { COMMISSION, makePlots, uid } from './shared/seed';
import { setUser, startMonitoring } from './monitoring';

/*
 * Client data layer. The server is the source of truth and enforces every
 * permission; this file only calls the API and re-reads the data the
 * current user is allowed to see (GET /api/bootstrap).
 */

export { COMMISSION, makePlots };
export const newId = uid;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', 'Network error');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json?.error?.code ?? 'generic', json?.error?.message ?? 'Error');
  return json as T;
}

/** Errors are announced as a window event; the toast layer shows them translated. */
const report = (e: unknown) => {
  const code = e instanceof ApiError ? e.code : 'generic';
  window.dispatchEvent(new CustomEvent('waab:error', { detail: { code, message: e instanceof Error ? e.message : '' } }));
};

interface Boot { db: DB; me: User | null; flags: string[]; monitoring?: { dsn: string; environment: string } | null }

function useStoreState() {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const b = await api<Boot>('/bootstrap');
      // Waiting on someone first, then running rentals, then finished ones; newest first within each.
      const rank = (s: string) => (['requested', 'approved', 'signed'].includes(s) ? 0 : s === 'active' ? 1 : 2);
      b.db.bookings.sort((x, y) => rank(x.status) - rank(y.status) || y.start.localeCompare(x.start));
      setBoot(b); setFailed(false);
      void startMonitoring(b.monitoring, b.me?.id); setUser(b.me?.id);
    }
    catch (e) { setFailed(true); report(e); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  /** Run a write, then reload. Resolves true on success; errors are reported, not thrown. */
  const run = async (path: string, method: string, body?: unknown) => {
    try { await api(path, method, body); await refresh(); return true; }
    catch (e) { report(e); return false; }
  };

  const actions = {
    async login(email: string, password: string) {
      try { const r = await api<{ user: User }>('/auth/login', 'POST', { email, password }); await refresh(); return r.user; }
      catch (e) { report(e); return null; }
    },
    async logout() { await api('/auth/logout', 'POST').catch(() => {}); await refresh(); },
    async register(data: { name: string; email: string; phone: string; role: Role; password: string }) {
      try { const r = await api<{ user: User }>('/auth/register', 'POST', data); await refresh(); return r.user; }
      catch (e) { report(e); return null; }
    },
    async requestBooking(spaceId: string, plotIds: string[], months: number, start: string) {
      try { const r = await api<{ booking: { id: string } }>('/bookings', 'POST', { spaceId, plotIds, months, start }); await refresh(); return r.booking.id; }
      catch (e) { report(e); await refresh(); return null; }
    },
    decideBooking: (id: string, approve: boolean) => run(`/bookings/${id}/decision`, 'POST', { approve }),
    signBooking: (id: string, signature: string) => run(`/bookings/${id}/sign`, 'POST', { signature }),
    /** Demo: pays at once (true). Stripe: leaves for Stripe's checkout page ('redirect'). */
    async payBooking(id: string, method: Payment['method']): Promise<boolean | 'redirect'> {
      try {
        const stripe = boot?.flags.includes('stripe');
        const r = await api<{ checkoutUrl?: string }>(`/bookings/${id}/pay`, 'POST', stripe ? {} : { method });
        if (r.checkoutUrl) {
          if (!/^https:\/\/checkout\.stripe\.com\//.test(r.checkoutUrl)) throw new ApiError(502, 'generic', 'Unexpected checkout address');
          window.location.assign(r.checkoutUrl);
          return 'redirect';
        }
        await refresh(); return true;
      } catch (e) { report(e); return false; }
    },
    /** Back from Stripe: the server asks Stripe whether it was paid. */
    async confirmPayment(id: string, sessionId: string) {
      try { const r = await api<{ status: string }>(`/bookings/${id}/pay/confirm`, 'POST', { sessionId }); await refresh(); return r.status; }
      catch (e) { report(e); return null; }
    },
    cancelBooking: (id: string) => run(`/bookings/${id}/cancel`, 'POST'),
    setCrop: (id: string, crop: string) => run(`/bookings/${id}/crop`, 'PATCH', { crop }),
    addLog: (id: string, log: Omit<CropLog, 'id' | 'date'>) => run(`/bookings/${id}/logs`, 'POST', log),
    saveSpace(space: Space) {
      // The server rebuilds the plots itself; send the layout, not the plot list.
      const have = new Set(space.plots.map((p) => p.id));
      const off = Array.from({ length: space.cols * space.rows }, (_, i) => i).filter((i) => !have.has(`p${i}`));
      const payload = {
        name: space.name, description: space.description, emirate: space.emirate, city: space.city, lat: space.lat, lng: space.lng,
        totalArea: space.totalArea, cols: space.cols, rows: space.rows, price: space.plots[0]?.price ?? 0, off, facilities: space.facilities, photos: space.photos,
      };
      const exists = boot?.db.spaces.some((s) => s.id === space.id);
      return exists ? run(`/spaces/${space.id}`, 'PUT', payload) : run('/spaces', 'POST', payload);
    },
    reviewSpace: (id: string, approve: boolean, note?: string) => run(`/admin/spaces/${id}/review`, 'POST', { approve, note: note || undefined }),
    setUser: (id: string, patch: Partial<Pick<User, 'verified' | 'suspended'>>) => run(`/admin/users/${id}`, 'PATCH', patch),
    refund: (id: string) => run(`/admin/payments/${id}/refund`, 'POST'),
    complain: (subject: string, body: string, bookingId?: string) => run('/complaints', 'POST', { subject, body, bookingId }),
    resolveComplaint: (id: string) => run(`/admin/complaints/${id}/resolve`, 'POST'),
    sendNotice: (to: Notice['to'], title: string, body: string) => run('/admin/notices', 'POST', { to, title, body }),
    markRead: () => run('/notices/read', 'POST'),
    addAdvisor: (a: Omit<Advisor, 'id'>) => run('/admin/advisors', 'POST', { name: a.name, specialty: a.specialty, years: a.years }),
    toggleAdvisor: (id: string) => run(`/admin/advisors/${id}/toggle`, 'PATCH'),
    addArticle: (a: Omit<Article, 'id'>) => run('/admin/articles', 'POST', a),
    removeArticle: (id: string) => run(`/admin/articles/${id}`, 'DELETE'),
    ask: (advisorId: string, text: string) => run('/questions', 'POST', { advisorId, text }),
    answer: (id: string, answer: string) => run(`/admin/questions/${id}/answer`, 'POST', { answer }),
    review: (bookingId: string, stars: number, comment: string) => run(`/bookings/${bookingId}/review`, 'POST', { stars, comment }),
    hideReview: (id: string, hidden: boolean) => run(`/admin/reviews/${id}`, 'PATCH', { hidden }),
    refresh,
  };

  return { boot, failed, actions };
}

type Inner = ReturnType<typeof useStoreState>;
const StoreCtx = createContext<{ db: DB; me: User | null; flags: Set<string>; actions: Inner['actions'] }>(null!);

export function StoreProvider({ children, loading, offline }: { children: ReactNode; loading: ReactNode; offline: (retry: () => void) => ReactNode }) {
  const { boot, failed, actions } = useStoreState();
  const value = useMemo(() => (boot ? { db: boot.db, me: boot.me, flags: new Set(boot.flags), actions } : null), [boot]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!value) return <>{failed ? offline(actions.refresh) : loading}</>;
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
export const useStore = () => useContext(StoreCtx);

export function useMyNotices() {
  const { db, me } = useStore();
  return useMemo(() => (me ? db.notices.filter((n) => n.to === 'all' || n.to === me.role || n.to === me.id) : []), [db.notices, me]);
}
