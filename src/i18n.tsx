import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'ar' | 'en';

const en = {
  brand: "Wa'ab",
  tagline: 'Every space is a chance to farm.',
  byline: 'A project by the UAE Youth Agriculture Ambassadors',
  switchLang: 'العربية',
  // nav
  explore: 'Explore land', myPlots: 'My plots', contracts: 'Contracts', guidance: 'Guidance',
  dashboard: 'Dashboard', mySpaces: 'My spaces', requests: 'Requests', income: 'Income',
  overview: 'Overview', listings: 'Listings', users: 'Users', bookings: 'Bookings', payments: 'Payments',
  complaints: 'Complaints', notifications: 'Notifications', content: 'Advisors & content', reports: 'Reports',
  signOut: 'Sign out', signIn: 'Sign in', signUp: 'Create account', getStarted: 'Get started',
  // landing
  heroA: 'Unused land,', heroB: 'waiting for your hands.',
  heroSub: "Wa'ab connects owners of unused farm space with people who want to grow. Verified plots, an organised contract, and specialists beside you from seed to harvest.",
  iWantToGrow: 'I want to grow', iHaveLand: 'I have land',
  stat1: 'of UAE food is imported', stat2: 'farms in the UAE', stat3: 'of vegetable demand met locally',
  howTitle: 'From empty land to first harvest', how1: 'The owner lists the space', how2: "Wa'ab verifies and approves it", how3: 'You book a plot under a clear contract', how4: 'Farming starts, with guidance',
  whyTitle: 'Why Wa\'ab', why1t: 'Trust', why1: 'Every space is inspected and every contract is organised and signed in the app.',
  why2t: 'Ready to farm', why2: 'Pick your exact plot on the field map, then get services and guidance in one place.',
  why3t: 'Local', why3: 'Arabic-first and built around UAE farms and the National Food Security Strategy 2051.',
  liveField: 'Live field', plotsOpen: 'plots open now',
  // auth
  showTyped: 'Show what I typed', capsOn: 'Caps Lock is on', farmTour: 'Farms on Wa\'ab',
  pwTooShort: 'At least 8 characters', pwWeak: 'Weak', pwOk: 'Fair', pwGood: 'Good', pwStrong: 'Strong',
  welcomeBack: 'Welcome back', joinWaab: "Join Wa'ab", name: 'Full name', email: 'Email', phone: 'Phone', password: 'Password',
  iAm: 'I am a', roleGrower: 'Grower', roleOwner: 'Land owner', roleAdmin: "Wa'ab team",
  roleGrowerDesc: 'I want a plot to farm', roleOwnerDesc: 'I have space to rent out',
  demoAccounts: 'Try a demo account', haveAccount: 'Already have an account?', noAccount: 'New here?',
  badLogin: 'No account found with this email.',
  // explore
  searchPh: 'Search a farm, city or area', all: 'All', filters: 'Filters', maxPrice: 'Max price / month', minSize: 'Min plot size',
  facilities: 'Facilities', results: 'spaces', perMonth: '/month', from: 'From', plotsFree: 'plots free', clear: 'Clear',
  noResults: 'No spaces match these filters yet.', mapView: 'Map', listView: 'List', sort: 'Sort', sortPrice: 'Lowest price', sortSize: 'Largest', sortRating: 'Top rated',
  // facilities
  f_water: 'Water', f_electricity: 'Electricity', f_soil: 'Ready soil', f_greenhouse: 'Greenhouse', f_tools: 'Tools', f_shade: 'Shade net', f_irrigation: 'Drip irrigation', f_parking: 'Parking',
  // emirates
  e_abudhabi: 'Abu Dhabi', e_dubai: 'Dubai', e_sharjah: 'Sharjah', e_ajman: 'Ajman', e_uaq: 'Umm Al Quwain', e_rak: 'Ras Al Khaimah', e_fujairah: 'Fujairah',
  // space detail
  aboutSpace: 'About this space', pickPlots: 'Pick your plot', fieldMap: 'Field map', available: 'Available', reserved: 'Reserved', rented: 'Rented', selected: 'Selected',
  rentalPeriod: 'Rental period', months: 'months', month: 'month', startDate: 'Start date', summary: 'Summary', plotsSel: 'Plots', monthly: 'Monthly', total: 'Total',
  requestBooking: 'Send booking request', selectPlotFirst: 'Select at least one plot', requestSent: 'Request sent. The owner will reply soon.',
  owner: 'Owner', verifiedSpace: "Verified by Wa'ab", area: 'Area', season: 'Season (6 months)', back: 'Back', signInToBook: 'Sign in to book',
  // bookings / contract
  status: 'Status', s_requested: 'Awaiting owner', s_approved: 'Ready to sign', s_rejected: 'Declined', s_signed: 'Awaiting payment', s_active: 'Active', s_completed: 'Completed', s_cancelled: 'Cancelled',
  signContract: 'Sign contract', payNow: 'Pay now', viewContract: 'View contract', contractTitle: 'Agricultural plot rental contract',
  contractParties: 'Parties', lessor: 'Lessor (owner)', lessee: 'Lessee (grower)', term: 'Term', clauses: 'Terms',
  c1: 'The plot is used for agriculture only. No permanent structures without written consent.',
  c2: 'Water and listed facilities are provided by the owner for the full term.',
  c3: 'Rent is paid through Wa\'ab. Wa\'ab keeps a 10% service commission.',
  c4: 'Either party can raise a complaint through Wa\'ab, which mediates disputes.',
  c5: 'At the end of the term the grower returns the plot clear of crops and waste.',
  signHere: 'Sign here', clearSig: 'Clear', agree: 'I have read and agree to the terms', confirmSign: 'Sign and continue', signedOn: 'Signed on',
  payment: 'Payment', payMethod: 'Payment method', card: 'Card', applePay: 'Apple Pay', bank: 'Bank transfer', payTotal: 'Pay', paid: 'Payment received. Your plot is active.',
  demoPay: 'Demo checkout: no real money moves.', noBookings: 'No bookings yet. Find a plot to get started.', cancel: 'Cancel',
  // tracker
  daysLeft: 'days left', dayOf: 'Day', of: 'of', crop: 'Crop', setCrop: 'What are you growing?', addLog: 'Add update', stage: 'Stage', note: 'Note',
  st_prep: 'Land prep', st_sowing: 'Sowing', st_sprouting: 'Sprouting', st_growing: 'Growing', st_flowering: 'Flowering', st_harvest: 'Harvest',
  journal: 'Field journal', noLogs: 'No updates yet. Log your first step.', save: 'Save', contractStatus: 'Contract', ends: 'Ends', reportIssue: 'Report an issue',
  // guidance
  advisors: 'Specialists', articles: 'Learn', askAdvisor: 'Ask', yourQuestion: 'Your question', send: 'Send', answered: 'Answered', waiting: 'Waiting for reply',
  years: 'yrs', online: 'Available', offline: 'Busy', readMin: 'min read', myQuestions: 'My questions',
  tag_season: 'Seasons', tag_water: 'Water', tag_soil: 'Soil', tag_pests: 'Pests', tag_harvest: 'Harvest',
  // owner
  addSpace: 'Add a space', editSpace: 'Edit space', activeContracts: 'Active contracts', monthlyIncome: 'Monthly income', totalEarned: 'Earned so far', occupancy: 'Occupancy', pendingReq: 'New requests',
  approve: 'Approve', reject: 'Reject', grower: 'Grower', plotsRented: 'rented', l_pending: 'Under review', l_published: 'Published', l_rejected: 'Needs changes',
  step1: 'Basics', step2: 'Location', step3: 'Photos', step4: 'Plots & price', step5: 'Facilities', next: 'Next', prev: 'Previous', submitReview: 'Submit for review',
  nameAr: 'Name (Arabic)', nameEn: 'Name (English)', descAr: 'Description (Arabic)', descEn: 'Description (English)', emirate: 'Emirate', cityAr: 'Area (Arabic)', cityEn: 'Area (English)',
  pinHint: 'Tap the map to drop your pin', uploadPhotos: 'Upload photos', photosHint: 'Add up to 6 photos. Without photos we show an aerial render of your plots.',
  totalArea: 'Total area (m²)', gridCols: 'Columns', gridRows: 'Rows', pricePerPlot: 'Price per plot / month (AED)', plotSize: 'Each plot', divideHint: 'Your land is split into equal plots. Tap a plot to switch it off.',
  submitted: 'Submitted. Our team will verify your space before it goes live.', income12: 'Income, last 6 months', net: 'Net after 10% commission', noSpaces: 'You have not listed any space yet.',
  reviewNote: 'Note from reviewer',
  // admin
  verifyQueue: 'Verification queue', approvePublish: 'Approve & publish', rejectWithNote: 'Send back', notePh: 'Reason, visible to the owner',
  totalUsers: 'Users', liveListings: 'Live listings', gmv: 'Booking value', revenue: 'Wa\'ab revenue', suspend: 'Suspend', restore: 'Restore', verify: 'Verify',
  role: 'Role', joined: 'Joined', amount: 'Amount', fee: 'Commission', method: 'Method', date: 'Date', refund: 'Refund', refunded: 'Refunded', resolve: 'Mark resolved', open: 'Open', resolved: 'Resolved',
  sendNotice: 'Send notification', audience: 'Audience', everyone: 'Everyone', title: 'Title', message: 'Message', sent: 'Sent',
  addAdvisor: 'Add specialist', addArticle: 'Add article', specialty: 'Specialty', yearsExp: 'Years of experience', body: 'Content', tag: 'Topic', minutes: 'Minutes',
  bookingsByEmirate: 'Plots rented by emirate', funnel: 'Booking funnel', recentActivity: 'Recent activity', export: 'Export CSV', flag: 'Flag', reply: 'Reply', answer: 'Answer',
  questions: 'Questions', inbox: 'Inbox',
  stripePay: 'You will pay on Stripe\'s secure page (card or Apple Pay). Wa\'ab never sees your card details.', payContinue: 'Continue to secure payment', payCancelled: 'Payment cancelled. You can try again any time.', payProcessing: 'Payment is being confirmed. This page will update shortly.',
  reviews: 'Reviews', newListing: 'New', rateSpace: 'Rate this farm', rateGrower: 'Rate the grower', yourRating: 'Your rating', reviewComment: 'Tell others about your experience (optional)', postReview: 'Post review', reviewThanks: 'Thanks! Your review is posted.', noReviews: 'No reviews yet.', reviewed: 'Reviewed', hiddenTag: 'Hidden', hideReview: 'Hide', showReview: 'Restore', growerRating: 'Grower rating',
  err_generic: 'Something went wrong. Please try again.', err_network: 'Cannot reach the server. Check your connection.', err_auth: 'Invalid email or password.', err_forbidden: 'You do not have access to this.',
  err_validation: 'Please check the highlighted information.', err_conflict: 'This changed in the meantime. Please refresh and try again.', err_not_found: 'Not found.', err_rate_limited: 'Too many attempts. Please wait a little.',
  err_disabled: 'This feature is temporarily unavailable.', err_payload_too_large: 'Files are too large.', loading: 'Loading…', offlineMsg: 'Cannot reach Wa\'ab right now.', retry: 'Try again', reload: 'Reload', noNotices: 'You are all caught up.', markRead: 'Mark all read', nothing: 'Nothing here yet.',
  newComplaint: 'New complaint', subject: 'Subject', details: 'Details', submit: 'Submit', complaintSent: 'Sent to the Wa\'ab team.',
  aed: 'AED', m2: 'm²', goodMorning: 'Good morning', goodEvening: 'Good evening', hello: 'Hello',
};

type Dict = typeof en;

const ar: Dict = {
  brand: 'وَعْب',
  tagline: 'كل مساحة فرصة للزراعة.',
  byline: 'مشروع من سفراء الزراعة الشباب في الإمارات',
  switchLang: 'English',
  explore: 'استكشف الأراضي', myPlots: 'مساحاتي', contracts: 'العقود', guidance: 'الإرشاد',
  dashboard: 'لوحة التحكم', mySpaces: 'مزارعي', requests: 'الطلبات', income: 'الدخل',
  overview: 'نظرة عامة', listings: 'الإعلانات', users: 'المستخدمون', bookings: 'الحجوزات', payments: 'المدفوعات',
  complaints: 'الشكاوى', notifications: 'الإشعارات', content: 'المرشدون والمحتوى', reports: 'التقارير',
  signOut: 'تسجيل الخروج', signIn: 'تسجيل الدخول', signUp: 'إنشاء حساب', getStarted: 'ابدأ الآن',
  heroA: 'أرضٌ غير مستغلة،', heroB: 'تنتظر يديك.',
  heroSub: 'وَعْب يربط أصحاب المساحات الزراعية غير المستغلة بمن يرغب في الزراعة. مساحات موثّقة، وعقد منظّم، ومختصون معك من البذرة إلى الحصاد.',
  iWantToGrow: 'أريد أن أزرع', iHaveLand: 'لدي أرض',
  stat1: 'من غذاء الإمارات مستورد', stat2: 'مزرعة في الإمارات', stat3: 'من الطلب على الخضار يُغطّى محلياً',
  howTitle: 'من أرض فارغة إلى أول حصاد', how1: 'المالك يعرض المساحة', how2: 'وَعْب يتحقق ويعتمد', how3: 'تحجز قطعة بعقد واضح', how4: 'تبدأ الزراعة مع الإرشاد',
  whyTitle: 'لماذا وَعْب', why1t: 'الثقة', why1: 'كل مساحة يتم فحصها، وكل عقد منظّم وموقّع داخل التطبيق.',
  why2t: 'جاهزة للزراعة', why2: 'اختر قطعتك بالضبط من خريطة الحقل، واحصل على الخدمات والإرشاد في مكان واحد.',
  why3t: 'محلي', why3: 'بالعربية أولاً، ومصمم حول مزارع الإمارات والاستراتيجية الوطنية للأمن الغذائي 2051.',
  liveField: 'الحقل الآن', plotsOpen: 'قطعة متاحة الآن',
  showTyped: 'إظهار ما كتبته', capsOn: 'مفتاح الأحرف الكبيرة مفعّل', farmTour: 'مزارع على وَعْب',
  pwTooShort: '8 أحرف على الأقل', pwWeak: 'ضعيفة', pwOk: 'مقبولة', pwGood: 'جيدة', pwStrong: 'قوية',
  welcomeBack: 'أهلاً بعودتك', joinWaab: 'انضم إلى وَعْب', name: 'الاسم الكامل', email: 'البريد الإلكتروني', phone: 'رقم الهاتف', password: 'كلمة المرور',
  iAm: 'أنا', roleGrower: 'مستأجر', roleOwner: 'صاحب مزرعة', roleAdmin: 'فريق وَعْب',
  roleGrowerDesc: 'أريد قطعة أرض للزراعة', roleOwnerDesc: 'لدي مساحة للإيجار',
  demoAccounts: 'جرّب حساباً تجريبياً', haveAccount: 'لديك حساب؟', noAccount: 'جديد هنا؟',
  badLogin: 'لا يوجد حساب بهذا البريد.',
  searchPh: 'ابحث عن مزرعة أو مدينة أو منطقة', all: 'الكل', filters: 'التصفية', maxPrice: 'أعلى سعر شهرياً', minSize: 'أقل مساحة للقطعة',
  facilities: 'المرافق', results: 'مساحة', perMonth: '/شهر', from: 'من', plotsFree: 'قطع متاحة', clear: 'مسح',
  noResults: 'لا توجد مساحات تطابق هذه التصفية حالياً.', mapView: 'الخريطة', listView: 'القائمة', sort: 'الترتيب', sortPrice: 'الأقل سعراً', sortSize: 'الأكبر', sortRating: 'الأعلى تقييماً',
  f_water: 'مياه', f_electricity: 'كهرباء', f_soil: 'تربة جاهزة', f_greenhouse: 'بيت محمي', f_tools: 'أدوات', f_shade: 'شبك تظليل', f_irrigation: 'ري بالتنقيط', f_parking: 'مواقف',
  e_abudhabi: 'أبوظبي', e_dubai: 'دبي', e_sharjah: 'الشارقة', e_ajman: 'عجمان', e_uaq: 'أم القيوين', e_rak: 'رأس الخيمة', e_fujairah: 'الفجيرة',
  aboutSpace: 'عن هذه المساحة', pickPlots: 'اختر قطعتك', fieldMap: 'خريطة الحقل', available: 'متاحة', reserved: 'محجوزة مؤقتاً', rented: 'مؤجرة', selected: 'مختارة',
  rentalPeriod: 'مدة الإيجار', months: 'أشهر', month: 'شهر', startDate: 'تاريخ البدء', summary: 'الملخص', plotsSel: 'القطع', monthly: 'شهرياً', total: 'الإجمالي',
  requestBooking: 'أرسل طلب الحجز', selectPlotFirst: 'اختر قطعة واحدة على الأقل', requestSent: 'تم إرسال الطلب. سيرد المالك قريباً.',
  owner: 'المالك', verifiedSpace: 'موثّقة من وَعْب', area: 'المساحة', season: 'موسم (6 أشهر)', back: 'رجوع', signInToBook: 'سجّل الدخول للحجز',
  status: 'الحالة', s_requested: 'بانتظار المالك', s_approved: 'جاهز للتوقيع', s_rejected: 'مرفوض', s_signed: 'بانتظار الدفع', s_active: 'نشط', s_completed: 'منتهي', s_cancelled: 'ملغى',
  signContract: 'وقّع العقد', payNow: 'ادفع الآن', viewContract: 'عرض العقد', contractTitle: 'عقد إيجار قطعة زراعية',
  contractParties: 'الأطراف', lessor: 'المؤجر (المالك)', lessee: 'المستأجر', term: 'المدة', clauses: 'البنود',
  c1: 'تُستخدم القطعة للزراعة فقط، ولا يُسمح بإنشاءات دائمة دون موافقة خطية.',
  c2: 'يوفّر المالك المياه والمرافق المذكورة طوال مدة العقد.',
  c3: 'يُدفع الإيجار عبر وَعْب، ويحتفظ وَعْب بعمولة خدمة 10٪.',
  c4: 'يحق لأي طرف تقديم شكوى عبر وَعْب، ويتولى وَعْب الوساطة في النزاعات.',
  c5: 'عند انتهاء المدة يُعيد المستأجر القطعة خالية من المزروعات والمخلفات.',
  signHere: 'وقّع هنا', clearSig: 'مسح', agree: 'قرأت البنود وأوافق عليها', confirmSign: 'وقّع وتابع', signedOn: 'تم التوقيع في',
  payment: 'الدفع', payMethod: 'طريقة الدفع', card: 'بطاقة', applePay: 'Apple Pay', bank: 'تحويل بنكي', payTotal: 'ادفع', paid: 'تم استلام الدفعة. قطعتك نشطة الآن.',
  demoPay: 'دفع تجريبي: لا تتم أي عملية مالية حقيقية.', noBookings: 'لا توجد حجوزات بعد. ابحث عن قطعة لتبدأ.', cancel: 'إلغاء',
  daysLeft: 'يوماً متبقياً', dayOf: 'اليوم', of: 'من', crop: 'المحصول', setCrop: 'ماذا تزرع؟', addLog: 'أضف تحديثاً', stage: 'المرحلة', note: 'ملاحظة',
  st_prep: 'تجهيز الأرض', st_sowing: 'البذر', st_sprouting: 'الإنبات', st_growing: 'النمو', st_flowering: 'الإزهار', st_harvest: 'الحصاد',
  journal: 'سجل الحقل', noLogs: 'لا توجد تحديثات بعد. سجّل خطوتك الأولى.', save: 'حفظ', contractStatus: 'العقد', ends: 'ينتهي', reportIssue: 'أبلغ عن مشكلة',
  advisors: 'المختصون', articles: 'تعلّم', askAdvisor: 'اسأل', yourQuestion: 'سؤالك', send: 'إرسال', answered: 'تمت الإجابة', waiting: 'بانتظار الرد',
  years: 'سنة', online: 'متاح', offline: 'مشغول', readMin: 'دقائق قراءة', myQuestions: 'أسئلتي',
  tag_season: 'المواسم', tag_water: 'المياه', tag_soil: 'التربة', tag_pests: 'الآفات', tag_harvest: 'الحصاد',
  addSpace: 'أضف مساحة', editSpace: 'تعديل المساحة', activeContracts: 'العقود النشطة', monthlyIncome: 'الدخل الشهري', totalEarned: 'إجمالي الأرباح', occupancy: 'نسبة الإشغال', pendingReq: 'طلبات جديدة',
  approve: 'قبول', reject: 'رفض', grower: 'المستأجر', plotsRented: 'مؤجرة', l_pending: 'قيد المراجعة', l_published: 'منشورة', l_rejected: 'تحتاج تعديل',
  step1: 'الأساسيات', step2: 'الموقع', step3: 'الصور', step4: 'القطع والسعر', step5: 'المرافق', next: 'التالي', prev: 'السابق', submitReview: 'أرسل للمراجعة',
  nameAr: 'الاسم (عربي)', nameEn: 'الاسم (إنجليزي)', descAr: 'الوصف (عربي)', descEn: 'الوصف (إنجليزي)', emirate: 'الإمارة', cityAr: 'المنطقة (عربي)', cityEn: 'المنطقة (إنجليزي)',
  pinHint: 'اضغط على الخريطة لتحديد موقعك', uploadPhotos: 'ارفع الصور', photosHint: 'أضف حتى 6 صور. بدون صور نعرض تصوراً جوياً لقطعك.',
  totalArea: 'المساحة الكلية (م²)', gridCols: 'الأعمدة', gridRows: 'الصفوف', pricePerPlot: 'سعر القطعة شهرياً (درهم)', plotSize: 'كل قطعة', divideHint: 'تُقسّم أرضك إلى قطع متساوية. اضغط على أي قطعة لإيقافها.',
  submitted: 'تم الإرسال. سيتحقق فريقنا من مساحتك قبل نشرها.', income12: 'الدخل خلال آخر 6 أشهر', net: 'الصافي بعد عمولة 10٪', noSpaces: 'لم تضف أي مساحة بعد.',
  reviewNote: 'ملاحظة المراجع',
  verifyQueue: 'قائمة التحقق', approvePublish: 'اعتماد ونشر', rejectWithNote: 'إعادة للمالك', notePh: 'السبب، يظهر للمالك',
  totalUsers: 'المستخدمون', liveListings: 'الإعلانات المنشورة', gmv: 'قيمة الحجوزات', revenue: 'إيرادات وَعْب', suspend: 'إيقاف', restore: 'استعادة', verify: 'توثيق',
  role: 'الدور', joined: 'الانضمام', amount: 'المبلغ', fee: 'العمولة', method: 'الطريقة', date: 'التاريخ', refund: 'استرداد', refunded: 'مسترد', resolve: 'تم الحل', open: 'مفتوحة', resolved: 'محلولة',
  sendNotice: 'إرسال إشعار', audience: 'الفئة', everyone: 'الجميع', title: 'العنوان', message: 'الرسالة', sent: 'تم الإرسال',
  addAdvisor: 'أضف مختصاً', addArticle: 'أضف مقالاً', specialty: 'التخصص', yearsExp: 'سنوات الخبرة', body: 'المحتوى', tag: 'الموضوع', minutes: 'الدقائق',
  bookingsByEmirate: 'القطع المؤجرة حسب الإمارة', funnel: 'مسار الحجز', recentActivity: 'آخر النشاطات', export: 'تصدير CSV', flag: 'تنبيه', reply: 'رد', answer: 'الإجابة',
  questions: 'الأسئلة', inbox: 'الوارد',
  stripePay: 'ستدفع عبر صفحة Stripe الآمنة (بطاقة أو Apple Pay). لا يطّلع وَعْب على بيانات بطاقتك.', payContinue: 'المتابعة إلى الدفع الآمن', payCancelled: 'تم إلغاء الدفع. يمكنك المحاولة مجدداً في أي وقت.', payProcessing: 'جارٍ تأكيد الدفع. ستُحدَّث الصفحة قريباً.',
  reviews: 'التقييمات', newListing: 'جديد', rateSpace: 'قيّم المزرعة', rateGrower: 'قيّم المستأجر', yourRating: 'تقييمك', reviewComment: 'أخبر الآخرين عن تجربتك (اختياري)', postReview: 'انشر التقييم', reviewThanks: 'شكراً! تم نشر تقييمك.', noReviews: 'لا توجد تقييمات بعد.', reviewed: 'تم التقييم', hiddenTag: 'مخفي', hideReview: 'إخفاء', showReview: 'إظهار', growerRating: 'تقييم المستأجر',
  err_generic: 'حدث خطأ. حاول مرة أخرى.', err_network: 'تعذر الاتصال بالخادم. تحقق من الاتصال.', err_auth: 'البريد أو كلمة المرور غير صحيحة.', err_forbidden: 'ليست لديك صلاحية لهذا.',
  err_validation: 'يرجى التحقق من البيانات المدخلة.', err_conflict: 'تغيّر هذا في الأثناء. حدّث الصفحة وحاول مجدداً.', err_not_found: 'غير موجود.', err_rate_limited: 'محاولات كثيرة. انتظر قليلاً.',
  err_disabled: 'هذه الخدمة غير متاحة مؤقتاً.', err_payload_too_large: 'حجم الملفات كبير جداً.', loading: 'جارٍ التحميل…', offlineMsg: 'تعذر الوصول إلى وَعْب حالياً.', retry: 'حاول مجدداً', reload: 'إعادة التحميل', noNotices: 'لا جديد حالياً.', markRead: 'تحديد الكل كمقروء', nothing: 'لا يوجد شيء بعد.',
  newComplaint: 'شكوى جديدة', subject: 'الموضوع', details: 'التفاصيل', submit: 'إرسال', complaintSent: 'تم الإرسال إلى فريق وَعْب.',
  aed: 'درهم', m2: 'م²', goodMorning: 'صباح الخير', goodEvening: 'مساء الخير', hello: 'أهلاً',
};

export type TKey = keyof Dict;
const dicts: Record<Lang, Dict> = { en, ar };

interface Ctx { lang: Lang; t: (k: TKey) => string; toggle: () => void; dir: 'rtl' | 'ltr'; L: <T>(o: { ar: T; en: T }) => T; money: (n: number) => string; num: (n: number) => string; date: (iso: string) => string; }
const I18n = createContext<Ctx>(null!);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('waab.lang') as Lang) || 'ar');
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    localStorage.setItem('waab.lang', lang);
    document.title = lang === 'ar' ? 'وَعْب | كل مساحة فرصة للزراعة' : "Wa'ab | Every space is a chance to farm";
    // Browser page translation (Chrome/Edge) swaps the words but keeps our direction,
    // so English would render right-to-left. Those browsers mark <html> with
    // translated-ltr / translated-rtl: follow that instead of the app language.
    const sync = () => {
      const c = html.classList;
      html.dir = c.contains('translated-ltr') ? 'ltr' : c.contains('translated-rtl') ? 'rtl' : dir;
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(html, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, [lang, dir]);
  const locale = lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE';
  const value: Ctx = {
    lang, dir,
    t: (k) => dicts[lang][k] ?? k,
    toggle: () => setLang((l) => (l === 'ar' ? 'en' : 'ar')),
    L: (o) => o[lang],
    num: (n) => new Intl.NumberFormat(locale).format(n),
    money: (n) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n)} ${dicts[lang].aed}`,
    date: (iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)),
  };
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useI18n = () => useContext(I18n);
