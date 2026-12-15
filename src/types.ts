export type Role = 'grower' | 'owner' | 'admin';
export type Emirate = 'abudhabi' | 'dubai' | 'sharjah' | 'ajman' | 'uaq' | 'rak' | 'fujairah';
export type Facility = 'water' | 'electricity' | 'soil' | 'greenhouse' | 'tools' | 'shade' | 'irrigation' | 'parking';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  verified: boolean;
  suspended: boolean;
  joined: string; // ISO
  rating?: number; // average stars received (growers: from owners)
  reviews?: number; // how many reviews that average is based on
}

export interface Plot {
  id: string;
  label: string; // e.g. A1
  area: number; // m²
  price: number; // AED / month
  status: 'available' | 'reserved' | 'rented';
}

export type ListingStatus = 'pending' | 'published' | 'rejected';

export interface Space {
  id: string;
  ownerId: string;
  name: { ar: string; en: string };
  description: { ar: string; en: string };
  emirate: Emirate;
  city: { ar: string; en: string };
  lat: number;
  lng: number;
  totalArea: number;
  cols: number;
  rows: number;
  plots: Plot[];
  facilities: Facility[];
  photos: string[]; // data URLs; empty -> generated aerial art
  seed: number; // for generated art
  status: ListingStatus;
  reviewNote?: string;
  rating: number; // average stars from growers, 0 = no reviews yet
  reviews?: number; // number of reviews
  created: string;
}

export type BookingStatus = 'requested' | 'approved' | 'rejected' | 'signed' | 'active' | 'completed' | 'cancelled';

export interface Booking {
  id: string; // WB-1018
  spaceId: string;
  plotIds: string[];
  growerId: string;
  ownerId: string;
  months: number;
  start: string; // ISO date
  monthly: number;
  total: number;
  status: BookingStatus;
  created: string;
  approvedAt?: string;
  signature?: string; // data URL
  signedAt?: string;
  paidAt?: string;
  crop?: string;
  logs: CropLog[];
  reminders?: string[]; // reminder keys already sent, so each goes out once
}

/** A review after renting: the grower rates the space, the owner rates the grower. */
export interface Review {
  id: string;
  bookingId: string;
  spaceId: string;
  fromId: string;
  toId: string; // space id (about 'space') or grower id (about 'grower')
  about: 'space' | 'grower';
  stars: 1 | 2 | 3 | 4 | 5;
  comment: string;
  date: string;
  hidden?: boolean; // hidden by the Wa'ab team (moderation)
}

export interface CropLog {
  id: string;
  date: string;
  stage: 'prep' | 'sowing' | 'sprouting' | 'growing' | 'flowering' | 'harvest';
  note: string;
}

export interface Payment {
  id: string;
  bookingId: string;
  amount: number;
  fee: number; // platform commission
  method: 'card' | 'applepay' | 'bank';
  date: string;
  status: 'paid' | 'refunded';
  provider?: 'demo' | 'stripe';
  ref?: string; // provider reference, e.g. Stripe payment intent id
}

export interface Complaint {
  id: string;
  fromId: string;
  subject: string;
  body: string;
  bookingId?: string;
  status: 'open' | 'resolved';
  date: string;
}

export interface Notice {
  id: string;
  to: 'all' | Role | string; // role or user id
  title: string;
  body: string;
  date: string;
  readBy: string[];
}

export interface Advisor {
  id: string;
  name: { ar: string; en: string };
  specialty: { ar: string; en: string };
  years: number;
  available: boolean;
  hue: number;
}

export interface Article {
  id: string;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  tag: 'season' | 'water' | 'soil' | 'pests' | 'harvest';
  minutes: number;
}

export interface Question {
  id: string;
  growerId: string;
  advisorId: string;
  text: string;
  answer?: string;
  date: string;
}

export interface DB {
  users: User[];
  spaces: Space[];
  bookings: Booking[];
  payments: Payment[];
  complaints: Complaint[];
  notices: Notice[];
  advisors: Advisor[];
  articles: Article[];
  questions: Question[];
  reviews: Review[];
  seq: number;
}
