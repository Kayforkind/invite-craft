export interface BilingualScriptPreset {
  id: string;
  label: string;
  scriptName: string;
  dir: "ltr" | "rtl";
  fontFamily: string;
  header: string;
  subtitle: string;
}

export const BILINGUAL_PRESETS: BilingualScriptPreset[] = [
  {
    id: "none",
    label: "English Only (Default)",
    scriptName: "Latin",
    dir: "ltr",
    fontFamily: "var(--ic-font-display)",
    header: "",
    subtitle: "",
  },
  {
    id: "arabic-bismillah",
    label: "Arabic · Bismillah & Nikah",
    scriptName: "Arabic (RTL)",
    dir: "rtl",
    fontFamily: "'Amiri', 'Noto Naskh Arabic', Georgia, serif",
    header: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
    subtitle: "وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنفُسِكُمْ أَزْوَاجًا",
  },
  {
    id: "urdu-nikah",
    label: "Urdu · Dawat-e-Nikah & Walima",
    scriptName: "Urdu (RTL)",
    dir: "rtl",
    fontFamily: "'Amiri', 'Noto Nastaliq Urdu', Georgia, serif",
    header: "دعوتِ نکاح و ولیمہ",
    subtitle: "آپ کی تشریف آوری باعثِ مسرت و برکت ہوگی",
  },
  {
    id: "arabic-ramadan",
    label: "Arabic · Ramadan Kareem & Iftar",
    scriptName: "Arabic (RTL)",
    dir: "rtl",
    fontFamily: "'Amiri', 'Noto Naskh Arabic', Georgia, serif",
    header: "رَمَضَانُ كَرِيمٌ · شَهْرُ الرَّحْمَةِ وَالْبَرَكَةِ",
    subtitle: "اللَّهُمَّ لَكَ صُمْتُ وَعَلَى رِزْقِكَ أَفْطَرْتُ",
  },
  {
    id: "arabic-eid",
    label: "Arabic · Eid Mubarak",
    scriptName: "Arabic (RTL)",
    dir: "rtl",
    fontFamily: "'Amiri', 'Noto Naskh Arabic', Georgia, serif",
    header: "عِيدٌ مُبَارَكٌ وَكُلُّ عَامٍ وَأَنْتُمْ بِخَيْرٍ",
    subtitle: "تقبل الله منا ومنكم صالح الأعمال",
  },
  {
    id: "hebrew-mazel",
    label: "Hebrew · Mazel Tov & Chuppah",
    scriptName: "Hebrew (RTL)",
    dir: "rtl",
    fontFamily: "'Frank Ruhl Libre', 'Times New Roman', serif",
    header: "מַזָּל טוֹב · בְּסִימָן טוֹב",
    subtitle: "אֲנִי לְדוֹדִי וְדוֹדִי לִי",
  },
  {
    id: "hebrew-shabbat",
    label: "Hebrew · Shabbat, Seder & Hanukkah",
    scriptName: "Hebrew (RTL)",
    dir: "rtl",
    fontFamily: "'Frank Ruhl Libre', 'Times New Roman', serif",
    header: "שַׁבָּת שָׁלוֹם וּמוֹעֲדִים לְשִׂמְחָה",
    subtitle: "ברוכים הבאים לשולחן החג",
  },
  {
    id: "hindi-vivah",
    label: "Hindi / Sanskrit · Shubh Vivah",
    scriptName: "Devanagari",
    dir: "ltr",
    fontFamily: "'Noto Serif Devanagari', Georgia, serif",
    header: "॥ श्री गणेशाय नमः · शुभ विवाह ॥",
    subtitle: "सपरिवार पधारकर नवदम्पति को आशीर्वाद प्रदान करें",
  },
  {
    id: "punjabi-anand",
    label: "Punjabi / Gurmukhi · Anand Karaj",
    scriptName: "Gurmukhi",
    dir: "ltr",
    fontFamily: "'Cormorant Garamond', sans-serif",
    header: "ੴ ਸਤਿਗੁਰ ਪ੍ਰਸਾਦਿ · ਅਨੰਦ ਕਾਰਜ",
    subtitle: "ਸਤਿਗੁਰੂ ਦੀ ਹਜ਼ੂਰੀ ਵਿੱਚ ਆਸ਼ੀਰਵਾਦ ਦੇਣ ਦੀ ਕ੍ਰਿਪਾਲਤਾ ਕਰੋ ਜੀ",
  },
  {
    id: "persian-sofreh",
    label: "Persian · Sofreh Aghd & Nowruz",
    scriptName: "Persian (RTL)",
    dir: "rtl",
    fontFamily: "'Amiri', Georgia, serif",
    header: "به نام خداوند جان و خرد · پیوند آسمانی",
    subtitle: "حضور پرمهر شما روشنی‌بخش محفل ماست",
  },
  {
    id: "chinese-xi",
    label: "Chinese · Double Happiness (囍)",
    scriptName: "Chinese",
    dir: "ltr",
    fontFamily: "'Noto Serif SC', 'Songti SC', serif",
    header: "囍 · 百年好合 · 永結同心",
    subtitle: "敬備喜筵 恭候光臨",
  },
  {
    id: "korean-hanok",
    label: "Korean · Paebaek & Wedding",
    scriptName: "Hangul",
    dir: "ltr",
    fontFamily: "'Noto Serif SC', Georgia, serif",
    header: "소중한 분들을 초대합니다",
    subtitle: "두 사람이 사랑으로 하나 되는 날 함께해 주세요",
  },
  {
    id: "spanish-fiesta",
    label: "Spanish · Mis XV & Celebración",
    scriptName: "Español",
    dir: "ltr",
    fontFamily: "'Playfair Display', Georgia, serif",
    header: "Con la bendición de Dios y mis padres",
    subtitle: "Acompáñanos a celebrar una noche inolvidable",
  },
  {
    id: "greek-orthodox",
    label: "Greek · Orthodox Stefana Blessing",
    scriptName: "Greek",
    dir: "ltr",
    fontFamily: "'Cormorant Garamond', Georgia, serif",
    header: "Στέψον αὐτούς ἐν δόξῃ καὶ τιμῇ",
    subtitle: "Με χαρά σας προσκαλούμε στον γάμο μας",
  },
];

export function findBilingualPreset(id: string): BilingualScriptPreset | undefined {
  return BILINGUAL_PRESETS.find((p) => p.id === id);
}
