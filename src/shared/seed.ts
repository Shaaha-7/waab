import type { Booking, BookingStatus, Complaint, DB, Notice, Payment, Plot, Question, Review, Space, User, Advisor, Article } from '../types';
import { summarize } from './ratings';

/** Demo/seed data. Used by the server only when SEED_DEMO=true. */
export const COMMISSION = 0.1;
const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const daysFromNow = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
export const uid = () => Math.random().toString(36).slice(2, 10);


export function makePlots(cols: number, rows: number, plotArea: number, price: number, off: number[] = []): Plot[] {
  const plots: Plot[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (off.includes(i)) continue;
      plots.push({ id: `p${i}`, label: `${String.fromCharCode(65 + r)}${c + 1}`, area: plotArea, price, status: 'available' });
    }
  return plots;
}

export function seed(): DB {
  const users: User[] = [
    { id: 'u-grower', name: 'مريم الشامسي', email: 'maryam@waab.ae', phone: '+971 50 111 2233', role: 'grower', verified: true, suspended: false, joined: daysAgo(120) },
    { id: 'u-grower2', name: 'Omar Haddad', email: 'omar@waab.ae', phone: '+971 55 210 4410', role: 'grower', verified: true, suspended: false, joined: daysAgo(60) },
    { id: 'u-grower3', name: 'سارة النعيمي', email: 'sara@waab.ae', phone: '+971 52 909 1100', role: 'grower', verified: false, suspended: false, joined: daysAgo(9) },
    { id: 'u-owner', name: 'عبدالله الكتبي', email: 'abdulla@waab.ae', phone: '+971 50 777 8899', role: 'owner', verified: true, suspended: false, joined: daysAgo(200) },
    { id: 'u-owner2', name: 'Fatima Al Mazrouei', email: 'fatima@waab.ae', phone: '+971 56 300 4500', role: 'owner', verified: true, suspended: false, joined: daysAgo(150) },
    { id: 'u-owner3', name: 'خالد الظاهري', email: 'khalid@waab.ae', phone: '+971 50 432 1987', role: 'owner', verified: false, suspended: false, joined: daysAgo(4) },
    { id: 'u-admin', name: 'فريق وَعْب', email: 'team@waab.ae', phone: '+971 4 000 0000', role: 'admin', verified: true, suspended: false, joined: daysAgo(365) },
  ];

  const sp = (o: Partial<Space> & Pick<Space, 'id' | 'ownerId' | 'name' | 'emirate' | 'city' | 'cols' | 'rows'>, plotArea: number, price: number, off: number[] = []): Space => ({
    description: {
      ar: 'مساحة زراعية هادئة بتربة مُعدّة ومصدر مياه ثابت، مناسبة للخضار الموسمية والأعشاب. يتوفر عامل في الموقع للمساعدة في الري.',
      en: 'A quiet farm space with prepared soil and a steady water source, suited to seasonal vegetables and herbs. A farmhand on site can help with watering.',
    },
    lat: 24.2, lng: 55.7, totalArea: o.cols * o.rows * plotArea, plots: makePlots(o.cols, o.rows, plotArea, price, off),
    facilities: ['water', 'soil'], photos: [], seed: Math.floor(Math.random() * 1000), status: 'published', rating: 4.7, created: daysAgo(90), ...o,
  } as Space);

  const spaces: Space[] = [
    sp({ id: 's-sidr', ownerId: 'u-owner', name: { ar: 'مزرعة السدر', en: 'Al Sidr Farm' }, emirate: 'abudhabi', city: { ar: 'العين', en: 'Al Ain' }, cols: 4, rows: 2, lat: 24.19, lng: 55.76, facilities: ['water', 'electricity', 'soil', 'irrigation', 'tools'], seed: 11, rating: 4.9 }, 200, 150),
    sp({ id: 's-ghaf', ownerId: 'u-owner', name: { ar: 'بستان الغاف', en: 'Ghaf Orchard' }, emirate: 'abudhabi', city: { ar: 'الوثبة', en: 'Al Wathba' }, cols: 5, rows: 3, lat: 24.27, lng: 54.6, facilities: ['water', 'soil', 'shade', 'parking'], seed: 42, rating: 4.6 }, 120, 110, [14]),
    sp({ id: 's-nakheel', ownerId: 'u-owner2', name: { ar: 'واحة النخيل', en: 'Nakheel Oasis' }, emirate: 'dubai', city: { ar: 'الخوانيج', en: 'Al Khawaneej' }, cols: 3, rows: 3, lat: 25.22, lng: 55.48, facilities: ['water', 'electricity', 'greenhouse', 'irrigation', 'tools', 'parking'], seed: 77, rating: 4.8 }, 80, 240),
    sp({ id: 's-dhaid', ownerId: 'u-owner2', name: { ar: 'حقول الذيد', en: 'Dhaid Fields' }, emirate: 'sharjah', city: { ar: 'الذيد', en: 'Al Dhaid' }, cols: 6, rows: 2, lat: 25.29, lng: 55.88, facilities: ['water', 'soil', 'irrigation'], seed: 5, rating: 4.5 }, 250, 130),
    sp({ id: 's-masfout', ownerId: 'u-owner', name: { ar: 'مزرعة مصفوت', en: 'Masfout Terraces' }, emirate: 'ajman', city: { ar: 'مصفوت', en: 'Masfout' }, cols: 4, rows: 3, lat: 24.82, lng: 56.1, facilities: ['water', 'shade', 'tools'], seed: 93, rating: 4.4 }, 100, 95, [11]),
    sp({ id: 's-dibba', ownerId: 'u-owner2', name: { ar: 'سفوح دبا', en: 'Dibba Slopes' }, emirate: 'fujairah', city: { ar: 'دبا', en: 'Dibba' }, cols: 3, rows: 2, lat: 25.6, lng: 56.26, facilities: ['water', 'electricity', 'greenhouse', 'shade'], seed: 31, rating: 4.7 }, 150, 180),
    sp({ id: 's-hamra', ownerId: 'u-owner3', name: { ar: 'مزرعة الحمراء', en: 'Al Hamra Farm' }, emirate: 'rak', city: { ar: 'الحمراء', en: 'Al Hamra' }, cols: 4, rows: 2, lat: 25.7, lng: 55.79, facilities: ['water', 'soil'], seed: 64, status: 'pending', rating: 0, created: daysAgo(2) }, 180, 120),
    sp({ id: 's-falaj', ownerId: 'u-owner3', name: { ar: 'فلج المعلا', en: 'Falaj Al Mualla Plots' }, emirate: 'uaq', city: { ar: 'فلج المعلا', en: 'Falaj Al Mualla' }, cols: 3, rows: 2, lat: 25.42, lng: 55.85, facilities: ['water'], seed: 19, status: 'pending', rating: 0, created: daysAgo(1) }, 220, 90),
  ];

  const setPlot = (sid: string, ids: string[], status: Plot['status']) => {
    const s = spaces.find((x) => x.id === sid)!;
    s.plots.forEach((p) => ids.includes(p.id) && (p.status = status));
  };

  const mk = (id: string, spaceId: string, plotIds: string[], growerId: string, months: number, startOffset: number, status: BookingStatus, crop?: string): Booking => {
    const s = spaces.find((x) => x.id === spaceId)!;
    const monthly = plotIds.reduce((a, pid) => a + s.plots.find((p) => p.id === pid)!.price, 0);
    return { id, spaceId, plotIds, growerId, ownerId: s.ownerId, months, start: daysFromNow(startOffset), monthly, total: monthly * months, status, created: daysAgo(Math.max(1, -startOffset + 5)), crop, logs: [] };
  };

  const bookings: Booking[] = [
    mk('WB-1012', 's-sidr', ['p0', 'p1'], 'u-grower', 6, -48, 'active', 'طماطم وخيار'),
    mk('WB-1015', 's-nakheel', ['p4'], 'u-grower2', 3, -20, 'active', 'Basil & mint'),
    mk('WB-1016', 's-dhaid', ['p2', 'p3'], 'u-grower2', 6, -70, 'active', 'Okra'),
    mk('WB-1018', 's-sidr', ['p5'], 'u-grower3', 6, 7, 'requested'),
    mk('WB-1019', 's-ghaf', ['p6'], 'u-grower', 3, 10, 'approved'),
    mk('WB-1020', 's-masfout', ['p0', 'p1'], 'u-grower2', 6, 14, 'requested'),
  ];
  // Past seasons that have finished, so there are real reviews behind the ratings.
  const past: [string, string, string, string, number, number][] = [
    ['WB-0990', 's-sidr', 'p6', 'u-grower2', 3, -300], ['WB-0991', 's-sidr', 'p7', 'u-grower3', 3, -200],
    ['WB-0992', 's-ghaf', 'p3', 'u-grower', 4, -260], ['WB-0993', 's-nakheel', 'p2', 'u-grower', 3, -220],
    ['WB-0994', 's-dhaid', 'p0', 'u-grower', 6, -330], ['WB-0995', 's-masfout', 'p2', 'u-grower2', 3, -150],
    ['WB-0996', 's-dibba', 'p1', 'u-grower3', 2, -120], ['WB-0997', 's-nakheel', 'p5', 'u-grower2', 3, -180],
  ];
  past.forEach(([id, sid, pid, gid, m, off]) => {
    const b = mk(id, sid, [pid], gid, m, off, 'completed');
    b.signature = ''; b.signedAt = daysAgo(-off + 2); b.paidAt = daysAgo(-off + 1);
    bookings.push(b);
  });
  const rv = (bookingId: string, about: Review['about'], stars: Review['stars'], comment: string, ago: number): Review => {
    const b = bookings.find((x) => x.id === bookingId)!;
    return about === 'space'
      ? { id: uid(), bookingId, spaceId: b.spaceId, fromId: b.growerId, toId: b.spaceId, about, stars, comment, date: daysAgo(ago) }
      : { id: uid(), bookingId, spaceId: b.spaceId, fromId: b.ownerId, toId: b.growerId, about, stars, comment, date: daysAgo(ago) };
  };
  const reviews: Review[] = [
    rv('WB-0990', 'space', 5, 'Great soil and the owner fixed the drip line the same day.', 205),
    rv('WB-0991', 'space', 5, 'مزرعة نظيفة ومياه متوفرة طوال الوقت. أنصح بها للمبتدئين.', 110),
    rv('WB-0992', 'space', 4, 'مكان جميل وظل جيد، لكن الوصول صعب قليلاً بعد المطر.', 135),
    rv('WB-0993', 'space', 5, 'The greenhouse made summer growing possible. Highly recommended.', 125),
    rv('WB-0997', 'space', 4, 'Good tools and parking. Water pressure drops in the afternoon.', 85),
    rv('WB-0994', 'space', 4, 'أرض واسعة وسعر مناسب. تحتاج إلى مزيد من الظل.', 145),
    rv('WB-0995', 'space', 4, 'Quiet terraces, lovely view. Bring your own hose.', 60),
    rv('WB-0996', 'space', 5, 'هواء الجبل رائع والبيت المحمي مجهز بالكامل.', 60),
    rv('WB-0990', 'grower', 5, 'Kept the plot tidy and paid on time.', 204),
    rv('WB-0992', 'grower', 5, 'مستأجرة ملتزمة وتركت القطعة أفضل مما كانت.', 134),
    rv('WB-0995', 'grower', 4, 'Good tenant, a little late clearing the plot at the end.', 59),
  ];
  spaces.forEach((x) => Object.assign(x, summarize(reviews, 'space', x.id)));
  users.forEach((u) => { if (u.role === 'grower') Object.assign(u, summarize(reviews, 'grower', u.id)); });

  bookings[0].signature = ''; bookings[0].signedAt = daysAgo(50); bookings[0].paidAt = daysAgo(49);
  bookings[0].logs = [
    { id: uid(), date: daysAgo(46), stage: 'prep', note: 'تم حرث التربة وإضافة السماد العضوي.' },
    { id: uid(), date: daysAgo(40), stage: 'sowing', note: 'زراعة شتلات الطماطم في الصف الأول.' },
    { id: uid(), date: daysAgo(28), stage: 'sprouting', note: 'ظهور النموات الأولى للخيار.' },
    { id: uid(), date: daysAgo(9), stage: 'growing', note: 'تركيب دعامات للطماطم.' },
  ];
  setPlot('s-sidr', ['p0', 'p1'], 'rented'); setPlot('s-sidr', ['p5'], 'reserved');
  setPlot('s-sidr', ['p2', 'p3'], 'rented');
  setPlot('s-nakheel', ['p4'], 'rented'); setPlot('s-nakheel', ['p0', 'p1'], 'rented');
  setPlot('s-dhaid', ['p2', 'p3'], 'rented');
  setPlot('s-ghaf', ['p6'], 'reserved'); setPlot('s-masfout', ['p0', 'p1'], 'reserved');
  setPlot('s-ghaf', ['p0', 'p1', 'p2'], 'rented');

  const payments: Payment[] = [];
  const pay = (b: Booking, ago: number, method: Payment['method']) => payments.push({ id: `TX-${7000 + payments.length}`, bookingId: b.id, amount: b.total, fee: Math.round(b.total * COMMISSION), method, date: daysAgo(ago), status: 'paid' });
  pay(bookings[0], 49, 'applepay'); pay(bookings[1], 19, 'card'); pay(bookings[2], 69, 'bank');
  // historical revenue for charts
  [150, 120, 95, 60, 40, 25].forEach((ago, i) => payments.push({ id: `TX-${6900 + i}`, bookingId: `WB-10${i.toString().padStart(2, '0')}`, amount: [900, 1440, 720, 1800, 660, 1080][i], fee: [90, 144, 72, 180, 66, 108][i], method: (['card', 'applepay', 'bank'] as const)[i % 3], date: daysAgo(ago), status: 'paid' }));

  const complaints: Complaint[] = [
    { id: 'C-301', fromId: 'u-grower2', subject: 'Water pressure is low on plot C3', body: 'The drip line on my plot barely runs in the afternoon. Could the owner check the pump?', bookingId: 'WB-1016', status: 'open', date: daysAgo(2) },
    { id: 'C-298', fromId: 'u-owner2', subject: 'تأخر المستأجر في تنظيف القطعة', body: 'انتهى العقد قبل أسبوع والقطعة ما زالت تحتوي على مخلفات.', status: 'resolved', date: daysAgo(15) },
  ];

  const notices: Notice[] = [
    { id: uid(), to: 'all', title: 'موسم الزراعة الشتوي بدأ', body: 'هذا أفضل وقت لزراعة الطماطم والخس والجزر. تصفح الإرشادات الموسمية في قسم الإرشاد.', date: daysAgo(3), readBy: [] },
    { id: uid(), to: 'owner', title: 'Verification is now faster', body: 'Listings are now reviewed within 48 hours. Add clear photos to speed it up.', date: daysAgo(6), readBy: [] },
  ];

  const advisors: Advisor[] = [
    { id: 'a1', name: { ar: 'د. نورة الحمادي', en: 'Dr. Noura Al Hammadi' }, specialty: { ar: 'التربة والتسميد', en: 'Soil & fertility' }, years: 14, available: true, hue: 88 },
    { id: 'a2', name: { ar: 'م. سعيد البلوشي', en: 'Eng. Saeed Al Balushi' }, specialty: { ar: 'الري وترشيد المياه', en: 'Irrigation & water saving' }, years: 9, available: true, hue: 190 },
    { id: 'a3', name: { ar: 'ريم المهيري', en: 'Reem Al Muhairi' }, specialty: { ar: 'مكافحة الآفات العضوية', en: 'Organic pest control' }, years: 7, available: false, hue: 30 },
    { id: 'a4', name: { ar: 'م. يوسف الكعبي', en: 'Eng. Yousef Al Kaabi' }, specialty: { ar: 'البيوت المحمية', en: 'Greenhouses' }, years: 11, available: true, hue: 140 },
  ];

  const articles: Article[] = [
    { id: 'ar1', tag: 'season', minutes: 4, title: { ar: 'تقويم الزراعة في الإمارات', en: 'The UAE planting calendar' }, body: { ar: 'يبدأ الموسم الرئيسي من أكتوبر حتى أبريل. ازرع الطماطم والخيار والفلفل في أكتوبر، والخس والجرجير والبقدونس من نوفمبر. تجنب الزراعة المكشوفة في الصيف إلا للبامية والملوخية تحت شبك التظليل.', en: 'The main season runs October to April. Plant tomatoes, cucumbers and peppers in October, lettuce, rocket and parsley from November. Avoid open-field planting in summer except okra and molokhia under shade net.' } },
    { id: 'ar2', tag: 'water', minutes: 3, title: { ar: 'الري بالتنقيط خطوة بخطوة', en: 'Drip irrigation, step by step' }, body: { ar: 'الري بالتنقيط يوفر حتى 60٪ من المياه. اسقِ في الصباح الباكر أو بعد المغرب، وافحص النقاطات أسبوعياً لأن الأملاح قد تسدها.', en: 'Drip irrigation saves up to 60% of water. Water early morning or after sunset, and check emitters weekly since salts can block them.' } },
    { id: 'ar3', tag: 'soil', minutes: 5, title: { ar: 'تحسين التربة الرملية', en: 'Improving sandy soil' }, body: { ar: 'أضف 5 إلى 10 كغ من السماد العضوي المتحلل لكل متر مربع، واخلطه مع أول 20 سم من التربة. التغطية بالقش تقلل التبخر وتحمي الجذور.', en: 'Add 5 to 10 kg of well-rotted compost per square metre and mix it into the top 20 cm. Mulching with straw cuts evaporation and protects roots.' } },
    { id: 'ar4', tag: 'pests', minutes: 3, title: { ar: 'الذبابة البيضاء: الوقاية أولاً', en: 'Whitefly: prevention first' }, body: { ar: 'استخدم المصائد الصفراء اللاصقة، ورش زيت النيم أسبوعياً عند ظهور الإصابة. ازرع الريحان بجانب الطماطم فهو طارد طبيعي.', en: 'Use yellow sticky traps and spray neem oil weekly once you see them. Plant basil beside tomatoes as a natural repellent.' } },
    { id: 'ar5', tag: 'harvest', minutes: 2, title: { ar: 'متى تحصد الطماطم؟', en: 'When to harvest tomatoes' }, body: { ar: 'احصد عندما يتحول لون الثمرة إلى الأحمر بنسبة النصف، ثم اتركها تنضج في الظل. هذا يقلل التشقق في الحرارة العالية.', en: 'Pick when the fruit is half red, then let it ripen in the shade. This reduces cracking in high heat.' } },
  ];

  const questions: Question[] = [
    { id: uid(), growerId: 'u-grower', advisorId: 'a1', text: 'أوراق الطماطم بدأت تصفر من الأسفل، هل هي مشكلة تسميد؟', answer: 'غالباً نقص نيتروجين. أضيفي سماداً عضوياً متحللاً حول الساق وقللي الري قليلاً، وراقبي الأوراق الجديدة خلال أسبوع.', date: daysAgo(5) },
  ];

  return { users, spaces, bookings, payments, complaints, notices, advisors, articles, questions, reviews, seq: 1021 };
}

