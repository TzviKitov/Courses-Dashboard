/**
 * Every string of the public interface that depends on the language, in ONE place.
 *
 * - `he` is the text exactly as it was written before the Arabic interface existed.
 * - `ar` is simple, warm standard Arabic (the register East Jerusalem education and youth
 *   organisations write in), addressed to the reader in the plural. No dialect words in buttons,
 *   forms, errors or legal text. It was written by a non-native speaker and still needs a native
 *   review (see docs/arabic-ui-review.md, generated from this file).
 * - `{name}` is a placeholder; it must appear in both languages.
 * - "מענה" (a year-round service) is always «خدمة» (plural «خدمات»).
 *
 * Course content written by guides (titles, descriptions, ...) is never translated.
 */
export const DICTIONARY = {
  // ---------------------------------------------------------------- site
  "site.name": { he: "אבויויו", ar: "أبويويو" },
  "site.description": {
    he: "קורסים, קבוצות ומענים בקידום נוער וצעירים",
    ar: "دورات ومجموعات وخدمات في النهوض بالشبيبة والشباب",
  },
  "site.owner": {
    he: "החטיבה לקידום נוער וצעירים, עיריית ירושלים",
    ar: "شعبة النهوض بالشبيبة والشباب، بلدية القدس",
  },
  "site.ownerAddress": { he: "הלני המלכה 9, ירושלים", ar: "شارع الملكة هيلانة 9، القدس" },
  "site.ownerLead": { he: "מופעל על ידי", ar: "بإدارة" },
  "site.createdWith": { he: "נוצר באמצעות {site}", ar: "أُنشئت بواسطة {site}" },

  // ---------------------------------------------------------------- header / footer
  "nav.skip": { he: "דילוג לתוכן", ar: "تخطّي إلى المحتوى" },
  "nav.aria": { he: "ראשי", ar: "القائمة الرئيسية" },
  "nav.gallery": { he: "גלריה", ar: "المعرض" },
  "nav.staffLogin": { he: "כניסת צוות", ar: "دخول الطاقم" },
  "lang.switchAria": { he: "מעבר לשפה הערבית", ar: "التبديل إلى اللغة العبرية" },
  "footer.privacy": { he: "מדיניות פרטיות", ar: "سياسة الخصوصية" },
  "footer.terms": { he: "תנאי שימוש", ar: "شروط الاستخدام" },
  "footer.rights": { he: "עיון / תיקון / מחיקה", ar: "الاطّلاع / التصحيح / الحذف" },
  "footer.accessibility": { he: "נגישות", ar: "إمكانية الوصول" },

  // ---------------------------------------------------------------- gallery page
  "gallery.title": {
    he: "גלריית קורסים, קבוצות ואירועים",
    ar: "معرض الدورات والمجموعات والفعاليات",
  },
  "gallery.subtitle": {
    he: "מגלים קורסים, סדנאות והזדמנויות חדשות.",
    ar: "اكتشفوا دورات وورشات وفرص جديدة.",
  },
  "gallery.metaDescription": {
    he: "כל הקורסים, הקבוצות והאירועים הזמינים, עם סינון וחיפוש.",
    ar: "كل الدورات والمجموعات والفعاليات المتاحة، مع تصفية وبحث.",
  },
  "gallery.searchResults": { he: "תוצאות חיפוש: {q}", ar: "نتائج البحث: {q}" },
  "gallery.clearSearch": { he: "נקה חיפוש", ar: "مسح البحث" },
  "gallery.clearFilters": { he: "נקה פילטרים", ar: "مسح التصفية" },
  "gallery.loadError": { he: "שגיאה בטעינת הקורסים", ar: "حدث خطأ أثناء تحميل الدورات" },
  "gallery.emptySearchAndFilters": {
    he: "אין קורסים שתואמים לחיפוש או לפילטרים",
    ar: "لا توجد دورات تناسب البحث أو التصفية",
  },
  "gallery.emptySearch": {
    he: "אין קורסים שתואמים לחיפוש",
    ar: "لا توجد دورات تناسب بحثكم",
  },
  "gallery.emptyFilters": {
    he: "אין קורסים שתואמים לפילטרים",
    ar: "لا توجد دورات تناسب التصفية",
  },
  "gallery.emptyNone": { he: "אין קורסים פעילים כרגע", ar: "لا توجد دورات فعّالة حاليًا" },
  "gallery.hintSearchAndFilters": {
    he: "נסו מילת חיפוש אחרת, או שנו את הסינונים — כל אחד בנפרד.",
    ar: "جرّبوا كلمة بحث أخرى، أو غيّروا التصفية، أو امسحوا كلًّا منهما.",
  },
  "gallery.hintSearch": {
    he: "נסו מילת חיפוש אחרת, או נקו את החיפוש.",
    ar: "جرّبوا كلمة بحث أخرى، أو امسحوا البحث.",
  },
  "gallery.hintFilters": {
    he: "נסו לשנות את הסינונים, או נקו את הפילטרים.",
    ar: "جرّبوا تغيير التصفية، أو امسحوها.",
  },
  "gallery.hintNone": {
    he: "כשיווצרו קורסים חדשים הם יופיעו כאן. אפשר גם ליצור קורס דרך הכפתור בכותרת.",
    ar: "عند إضافة دورات جديدة ستظهر هنا.",
  },
  "gallery.showEnded": { he: "הצגת גם קורסים שהסתיימו", ar: "عرض الدورات المنتهية أيضًا" },
  "gallery.defaultNote": {
    he: "מוצגים כעת קורסים פתוחים להרשמה במזרח העיר.",
    ar: "نعرض الآن الدورات المفتوحة للتسجيل في شرقي القدس.",
  },
  "gallery.showAll": { he: "הצגת הכול", ar: "عرض الكل" },

  // ---------------------------------------------------------------- filters
  "filters.searchLabel": { he: "חיפוש קורס", ar: "بحث عن دورة" },
  "filters.searchPlaceholder": {
    he: "חיפוש לפי שם, תיאור או מיקום",
    ar: "ابحثوا بالاسم أو الوصف أو المكان",
  },
  "filters.clearSearch": { he: "נקה חיפוש", ar: "مسح البحث" },
  "filters.searchButton": { he: "חיפוש", ar: "بحث" },
  "filters.filter": { he: "סינון", ar: "تصفية" },
  "filters.chipAll": { he: "הכל", ar: "الكل" },
  "filters.chipOpen": { he: "פתוח להרשמה", ar: "مفتوح للتسجيل" },
  "filters.filterAndSort": { he: "סינון ומיון", ar: "تصفية وترتيب" },
  "filters.clearFilters": { he: "נקה פילטרים", ar: "مسح التصفية" },
  "filters.fewerOptions": { he: "פחות אפשרויות", ar: "خيارات أقل" },
  "filters.moreOptions": { he: "עוד אפשרויות", ar: "خيارات أكثر" },
  "filters.audience": { he: "קהל יעד", ar: "الفئة المستهدفة" },
  "filters.gender": { he: "מגדר", ar: "الجنس" },
  "filters.courseType": { he: "סוג קורס", ar: "نوع الدورة" },
  "filters.sector": { he: "מגזר", ar: "القطاع" },
  "filters.everyone": { he: "כולם", ar: "الجميع" },
  "filters.all": { he: "הכל", ar: "الكل" },
  "filters.activityStatus": { he: "סטטוס פעילות", ar: "حالة النشاط" },
  "filters.maxPrice": { he: 'מחיר מקסימלי (ש"ח)', ar: "أعلى سعر (شيكل)" },
  "filters.noCeiling": { he: "ללא תקרה", ar: "بدون حد أعلى" },
  "filters.sort": { he: "מיון", ar: "ترتيب" },
  "filters.rangeTitle": { he: "טווח פעילות הקורס", ar: "فترة نشاط الدورة" },
  "filters.rangeHint": {
    he: "יוצגו קורסים שהיו פעילים גם בחלק מהטווח",
    ar: "ستظهر الدورات التي كانت نشطة ولو في جزء من الفترة",
  },
  "filters.dateFrom": { he: "מתאריך", ar: "من تاريخ" },
  "filters.dateTo": { he: "עד תאריך", ar: "حتى تاريخ" },
  "filters.reset": { he: "ניקוי", ar: "مسح" },
  "filters.showResults": { he: "הצגת תוצאות", ar: "عرض النتائج" },
  "filters.showCount": { he: "הצגת {n} קורסים", ar: "عرض {n} دورة" },
  "sheet.close": { he: "סגירת הסינון", ar: "إغلاق التصفية" },
  "sheet.drag": { he: "גרירה לסגירה", ar: "اسحبوا للإغلاق" },
  "sheet.closeButton": { he: "סגירה", ar: "إغلاق" },

  "sort.recent": { he: "חדשים ביותר", ar: "الأحدث" },
  "sort.popular": { he: "פופולריים", ar: "الأكثر شعبية" },
  "sort.starting_soon": { he: "פותחים בקרוב", ar: "تبدأ قريبًا" },

  // ---------------------------------------------------------------- label maps (stored values stay as they are)
  "courseType.one_time": { he: "אירועים (חד פעמי)", ar: "فعاليات (لمرة واحدة)" },
  "courseType.training": { he: "הכשרה/קבוצה", ar: "تدريب / مجموعة" },
  "courseType.year_round": { he: "מענה (פתוח כל השנה)", ar: "خدمة دائمة (طوال السنة)" },

  "audience.youth": { he: "נוער", ar: "شبيبة" },
  "audience.young_adults": { he: "צעירים", ar: "شباب وشابات" },
  "audience.adults": { he: "מבוגרים", ar: "بالغين" },
  "audience.seniors": { he: "גיל הזהב", ar: "كبار السن" },
  "audience.parents": { he: "הורים", ar: "أهالي" },
  "audience.professionals": { he: "אנשי מקצוע", ar: "مختصّين" },
  "audience.students": { he: "סטודנטים", ar: "طلاب" },
  "audience.general": { he: "כללי", ar: "عام" },

  "gender.men_only": { he: "רק גברים", ar: "رجال فقط" },
  "gender.women_only": { he: "רק נשים", ar: "نساء فقط" },
  "gender.everyone": { he: "כולם", ar: "للجميع" },

  "sector.haredi": { he: "חרדים", ar: "حريديم" },
  "sector.religious": { he: "דתי", ar: "متديّنون" },
  "sector.east_jerusalem": { he: "מזרח העיר", ar: "شرقي القدس" },
  "sector.general": { he: "כללי", ar: "عام" },

  "availability.open": { he: "פתוחים כעת", ar: "المفتوحة الآن" },
  "availability.year_round": { he: "מענה (פתוח כל השנה)", ar: "خدمة دائمة (طوال السنة)" },
  "availability.ended": { he: "הסתיימו", ar: "انتهت" },
  "availability.open_from": { he: "פתוחים מ-", ar: "مفتوحة من" },
  "availability.active_range": { he: "פעילים בטווח זמן", ar: "نشطة خلال فترة زمنية" },

  // status shown on a single course (lib/landings/availability.ts)
  "status.open": { he: "פתוח", ar: "مفتوح" },
  "status.year_round": { he: "מענה (פתוח כל השנה)", ar: "خدمة دائمة (طوال السنة)" },
  "status.registration_closed": { he: "ההרשמה נסגרה", ar: "التسجيل مغلق" },
  "status.ended": { he: "הסתיים", ar: "انتهى" },

  // ---------------------------------------------------------------- course tile
  "tile.openForRegistration": { he: "פתוח להרשמה", ar: "مفتوح للتسجيل" },
  "tile.registrationClosed": { he: "ההרשמה נסגרה", ar: "التسجيل مغلق" },
  "tile.details": { he: "לפרטים והרשמה", ar: "للتفاصيل والتسجيل" },
  "tile.flexibleDate": { he: "תאריך גמיש", ar: "تاريخ مرن" },
  "tile.free": { he: "חינם", ar: "مجاني" },
  "tile.price": { he: '{n} ש"ח', ar: "{n} شيكل" },
  "tile.dateFormat": { he: "{day} ב{month} {year}", ar: "{day} {month} {year}" },
  "tile.noImage": { he: "ללא תמונה", ar: "بدون صورة" },
  "tile.untitled": { he: "ללא כותרת", ar: "بدون عنوان" },
  "tile.courseAlt": { he: "קורס", ar: "دورة" },
  "tile.like": { he: "סמן לייק", ar: "إعجاب" },
  "tile.unlike": { he: "בטל לייק", ar: "إلغاء الإعجاب" },

  "month.1": { he: "ינואר", ar: "كانون الثاني" },
  "month.2": { he: "פברואר", ar: "شباط" },
  "month.3": { he: "מרץ", ar: "آذار" },
  "month.4": { he: "אפריל", ar: "نيسان" },
  "month.5": { he: "מאי", ar: "أيار" },
  "month.6": { he: "יוני", ar: "حزيران" },
  "month.7": { he: "יולי", ar: "تموز" },
  "month.8": { he: "אוגוסט", ar: "آب" },
  "month.9": { he: "ספטמבר", ar: "أيلول" },
  "month.10": { he: "אוקטובר", ar: "تشرين الأول" },
  "month.11": { he: "נובמבר", ar: "تشرين الثاني" },
  "month.12": { he: "דצמבר", ar: "كانون الأول" },


  // ---------------------------------------------------------------- landing page
  "landing.notFound": { he: "דף לא נמצא", ar: "الصفحة غير موجودة" },
  "landing.backToGallery": { he: "חזרה לגלריה", ar: "العودة إلى المعرض" },
  "landing.heroAlt": { he: "תמונה: {title}", ar: "صورة: {title}" },
  "landing.sectionAbout": { he: "על המענה", ar: "عن الخدمة" },
  "landing.sectionAbout.one_time": { he: "על האירוע", ar: "عن الفعالية" },
  "landing.sectionAbout.training": { he: "על ההכשרה/קבוצה", ar: "عن التدريب / المجموعة" },
  "landing.sectionSyllabus": { he: "סילבוס / שלבי התכנית", ar: "المنهاج / مراحل البرنامج" },
  "landing.sectionFaq": { he: "שאלות נפוצות", ar: "أسئلة شائعة" },
  "landing.sectionDetails": { he: "פרטי המענה", ar: "تفاصيل الخدمة" },
  "landing.sectionDetails.one_time": { he: "פרטי האירוע", ar: "تفاصيل الفعالية" },
  "landing.sectionDetails.training": { he: "פרטי ההכשרה/קבוצה", ar: "تفاصيل التدريب / المجموعة" },
  "landing.sectionPartners": { he: "שותפים", ar: "شركاء" },
  "detail.dates": { he: "תאריכים", ar: "التواريخ" },
  "detail.hours": { he: "שעות", ar: "الساعات" },
  "detail.days": { he: "ימים", ar: "الأيام" },
  "detail.location": { he: "מיקום", ar: "المكان" },
  "detail.duration": { he: "משך המענה", ar: "مدة الخدمة" },
  "detail.duration.one_time": { he: "משך האירוע", ar: "مدة الفعالية" },
  "detail.duration.training": { he: "משך ההכשרה/קבוצה", ar: "مدة التدريب / المجموعة" },
  "detail.audience": { he: "קהל יעד", ar: "الفئة المستهدفة" },
  "detail.ageRange": { he: "טווח גילאים", ar: "الفئة العمرية" },
  "detail.sector": { he: "מגזר", ar: "القطاع" },
  "detail.gender": { he: "הפרדה מגדרית", ar: "الفصل حسب الجنس" },
  "detail.courseType": { he: "סוג", ar: "النوع" },
  "detail.programAreas": { he: "מאיפה בקידום", ar: "المنطقة أو المجال" },
  "detail.contactStaff": { he: "פרטי קשר (לצוות בלבד)", ar: "بيانات التواصل (للطاقم فقط)" },
  "detail.contact": { he: "לפרטים נוספים", ar: "لتفاصيل أكثر" },

  // ---------------------------------------------------------------- registration (card, sheet, form)
  "reg.title": { he: "הרשמה למענה", ar: "التسجيل في الخدمة" },
  "reg.title.one_time": { he: "הרשמה לאירוע", ar: "التسجيل في الفعالية" },
  "reg.title.training": { he: "הרשמה להכשרה/קבוצה", ar: "التسجيل في التدريب / المجموعة" },
  "reg.intro": {
    he: "השאירו פרטים ונחזור אליכם לשיחת היכרות",
    ar: "اتركوا تفاصيلكم وسنتواصل معكم لمحادثة تعارف",
  },
  "reg.pay": { he: "לתשלום", ar: "للدفع" },
  "reg.closedTitle": { he: "ההרשמה סגורה", ar: "التسجيل مغلق" },
  "reg.closedText": {
    he: "הפעילות כבר התחילה ולכן ההרשמה דרך האתר נסגרה. אפשר לפנות לאיש הקשר של הפעילות.",
    ar: "بدأ النشاط، لذلك أُغلق التسجيل عبر الموقع. يمكنكم التواصل مع المسؤول عن النشاط.",
  },
  "reg.endedTitle": { he: "הפעילות הסתיימה", ar: "انتهى النشاط" },
  "reg.endedText": {
    he: "הפעילות הסתיימה ולכן אי אפשר להירשם אליה יותר. אפשר לחפש מענה דומה בגלריה.",
    ar: "انتهى النشاط ولم يعد التسجيل متاحًا. يمكنكم البحث عن خدمة مشابهة في المعرض.",
  },
  "reg.toGallery": { he: "לגלריה", ar: "للمعرض" },
  "reg.open": { he: "להרשמה", ar: "للتسجيل" },
  "reg.close": { he: "סגור", ar: "إغلاق" },
  "reg.fullName": { he: "שם מלא", ar: "الاسم الكامل" },
  "reg.fullNamePlaceholder": { he: "ישראל ישראלי", ar: "الاسم الأول واسم العائلة" },
  "reg.phone": { he: "טלפון", ar: "الهاتف" },
  "reg.authTitle": { he: "אימות חשבון", ar: "تأكيد الحساب" },
  "reg.authConnected": { he: "✓ מחובר", ar: "✓ تم تسجيل الدخول" },
  "reg.authRequired": { he: "(חובה להרשמה)", ar: "(مطلوب للتسجيل)" },
  "reg.modeEmail": { he: "מייל וסיסמה", ar: "بريد إلكتروني وكلمة سر" },
  "reg.sendSms": { he: "שלח קוד ב-SMS", ar: "إرسال رمز برسالة SMS" },
  "reg.otpPlaceholder": { he: "קוד בן 6 ספרות", ar: "رمز من 6 أرقام" },
  "reg.verifyCode": { he: "אמת קוד", ar: "تأكيد الرمز" },
  "reg.continueGoogle": { he: "המשך עם Google", ar: "المتابعة مع Google" },
  "reg.passwordPlaceholder": { he: "סיסמה", ar: "كلمة السر" },
  "reg.emailSignIn": { he: "התחבר / הירשם", ar: "تسجيل الدخول / فتح حساب" },
  "reg.errPhone": {
    he: "יש להזין מספר נייד ישראלי תקין (05X)",
    ar: "يرجى إدخال رقم هاتف محمول إسرائيلي صحيح (05X)",
  },
  "reg.errSendCode": { he: "שליחת קוד נכשלה", ar: "فشل إرسال الرمز" },
  "reg.errMissingCode": { he: "חסר קוד או מספר", ar: "الرمز أو الرقم غير مكتمل" },
  "reg.errEmail": { he: "נדרש אימייל", ar: "يرجى إدخال البريد الإلكتروني" },
  "reg.errPassword": { he: "הסיסמה לא עומדת בדרישות", ar: "كلمة السر لا تستوفي الشروط" },
  "reg.errVerify": { he: "אימות נכשל", ar: "فشل التأكيد" },
  "reg.email": { he: "אימייל", ar: "البريد الإلكتروني" },
  "reg.optional": { he: "(אופציונלי)", ar: "(اختياري)" },
  "reg.referral": { he: "דרך מי הגעת אלינו?", ar: "كيف وصلتم إلينا؟" },
  "reg.referralPlaceholder": {
    he: "למשל: שם המדריך או המטפל, חבר/ה, אינסטגרם",
    ar: "مثلًا: اسم المرشد أو المعالج، صديق أو صديقة، إنستغرام",
  },
  "reg.referralFriend": { he: "חבר/ה המליץ", ar: "نصيحة من صديق أو صديقة" },
  "reg.referralFacebook": { he: "פייסבוק", ar: "فيسبوك" },
  "reg.referralInstagram": { he: "אינסטגרם", ar: "إنستغرام" },
  "reg.referralGoogle": { he: "גוגל", ar: "جوجل" },
  "reg.referralLinkedin": { he: "לינקדאין", ar: "لينكدإن" },
  "reg.referralOther": { he: "אחר", ar: "غير ذلك" },
  "reg.interview": { he: "זמינות לראיון קבלה", ar: "التوفّر لمقابلة القبول" },
  "reg.interviewPlaceholder": {
    he: "באילו ימים ושעות נוח לך לקיים ראיון?",
    ar: "أي أيام وساعات تناسبكم للمقابلة؟",
  },
  "reg.interviewPick": { he: "בחרו מועד לראיון קבלה", ar: "اختاروا موعدًا لمقابلة القبول" },
  "reg.interviewHint": { he: "בחרו יום ואז שעה פנויה. שעות חצויות כבר תפוסות.", ar: "اختاروا يومًا ثم ساعة متاحة. الساعات المشطوبة محجوزة." },
  "reg.interviewChosen": { he: "נבחר: {when}", ar: "تم اختيار: {when}" },
  "reg.interviewFull": {
    he: "כל המועדים תפוסים כרגע. אפשר להמשיך בהרשמה ונחזור אליכם.",
    ar: "كل المواعيد محجوزة حاليًا. يمكنكم إكمال التسجيل وسنتواصل معكم.",
  },
  "reg.interviewTaken": { he: "המועד כבר נתפס. בחרו מועד אחר", ar: "هذا الموعد محجوز. اختاروا موعدًا آخر" },
  "reg.birthYear": { he: "שנת לידה", ar: "سنة الميلاد" },
  "reg.parentTitle": {
    he: "הסכמת הורה / אפוטרופוס (חובה לקטין)",
    ar: "موافقة الأهل أو الولي (إلزامية للقاصر)",
  },
  "reg.parentName": { he: "שם ההורה", ar: "اسم ولي الأمر" },
  "reg.parentPhone": { he: "טלפון הורה", ar: "هاتف ولي الأمر" },
  "reg.parentConsent": {
    he: "אני הורה/אפוטרופוס ומסכים/ה לאיסוף המידע ולתיעוד התנהגות בפעילות על ידי מדריכים, כולל היבט רגשי, כמפורט ב",
    ar: "أنا ولي أمر أو وصي وأوافق على جمع المعلومات وتوثيق السلوك في النشاط من قِبل المرشدين، بما في ذلك الجانب العاطفي، كما هو موضح في ",
  },
  "reg.privacyPolicy": { he: "מדיניות הפרטיות", ar: "سياسة الخصوصية" },
  "reg.marketing": {
    he: "אני מסכים/ה לקבל עדכונים ותזכורות על הפעילות (אופציונלי, נפרד מההרשמה). ניתן להסיר בכל עת.",
    ar: "أوافق على استلام تحديثات وتذكيرات عن النشاط (اختياري، ومنفصل عن التسجيل). يمكنكم الإلغاء في أي وقت.",
  },
  // the legal* and parentConsent pieces sit around links, so their spaces are part of the text
  "reg.legalBefore": {
    he: 'בלחיצה על "שלח הרשמה" אני מאשר/ת שקראתי את ',
    ar: 'بالضغط على "إرسال التسجيل" أنا أؤكد أنني قرأت ',
  },
  "reg.legalAnd": { he: " ואת ", ar: " و" },
  "reg.termsOfUse": { he: "תנאי השימוש", ar: "شروط الاستخدام" },
  "reg.legalMiddle": {
    he: ". המידע משמש לניהול הפעילות, כולל הערות מדריך על התנהגות. זכויות עיון/תיקון/מחיקה ב",
    ar: ". تُستخدم المعلومات لإدارة النشاط، بما في ذلك ملاحظات المرشد عن السلوك. حقوق الاطّلاع والتصحيح والحذف عبر ",
  },
  "reg.thisForm": { he: "טופס זה", ar: "هذا النموذج" },
  "reg.submit": { he: "שלח הרשמה", ar: "إرسال التسجيل" },
  "reg.sending": { he: "שולח...", ar: "جارٍ الإرسال..." },
  "reg.marketingNote": {
    he: "ההרשמה אינה כוללת הסכמה לקבלת דיוור שיווקי — סמנו את התיבה הייעודית אם תרצו עדכונים.",
    ar: "التسجيل لا يشمل الموافقة على استلام رسائل تسويقية، فعّلوا المربع الخاص إذا أردتم تحديثات.",
  },
  "reg.successTitle": { he: "ההרשמה התקבלה!", ar: "وصل تسجيلكم!" },
  "reg.successText": {
    he: "נחזור אליך בהקדם עם פרטים נוספים.",
    ar: "سنتواصل معكم قريبًا بتفاصيل أكثر.",
  },
  "reg.toastMissing": {
    he: "חסרים שדות חובה (מוקפים באדום)",
    ar: "هناك حقول إلزامية ناقصة (محاطة بالأحمر)",
  },
  "reg.toastMinor": {
    he: "לקטינים נדרשים פרטי הורה והסכמה מפורשת",
    ar: "للقاصرين يجب إدخال بيانات ولي الأمر وموافقته الصريحة",
  },
  "reg.toastAuth": {
    he: "יש להשלים אימות (SMS / Google / מייל) לפני השליחה",
    ar: "يرجى إكمال التأكيد (SMS / Google / بريد إلكتروني) قبل الإرسال",
  },
  "reg.toastFailed": {
    he: "שגיאה בשליחת ההרשמה. נסה שוב.",
    ar: "حدث خطأ أثناء إرسال التسجيل. جرّبوا مرة أخرى.",
  },

  "password.length": { he: "לפחות 10 תווים", ar: "10 رموز على الأقل" },
  "password.upper": { he: "אות גדולה באנגלית (A-Z)", ar: "حرف كبير بالإنجليزية (A-Z)" },
  "password.lower": { he: "אות קטנה באנגלית (a-z)", ar: "حرف صغير بالإنجليزية (a-z)" },
  "password.digit": { he: "ספרה (0-9)", ar: "رقم (0-9)" },
  "password.special": { he: "תו מיוחד (!@#$%^&* וכו')", ar: "رمز خاص (!@#$%^&* إلخ)" },
} as const satisfies Record<string, { he: string; ar: string }>;

export type TKey = keyof typeof DICTIONARY;
