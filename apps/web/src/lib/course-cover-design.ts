export type CoverAccentShape = 'ring' | 'wave' | 'beam';
export type CoverTopic =
  | 'dialogue'
  | 'listening'
  | 'grammar'
  | 'exam'
  | 'primary'
  | 'vocabulary'
  | 'reading'
  | 'general';

export interface CoverPalette {
  from: string;
  to: string;
  chipBg: string;
  chipText: string;
  bubbleBg: string;
  iconColor: string;
  accent: string;
}

export interface CourseCoverDesign {
  badge: string;
  accentShape: CoverAccentShape;
  icons: string[];
  palette: CoverPalette;
}

interface ThemeToken {
  palette: CoverPalette;
  accentShape: CoverAccentShape;
}

const THEME_POOL: ThemeToken[] = [
  {
    palette: {
      from: '#FFF4E8',
      to: '#FFE0C2',
      chipBg: 'rgba(255, 245, 232, 0.86)',
      chipText: '#B7652A',
      bubbleBg: 'rgba(255, 255, 255, 0.72)',
      iconColor: '#C96F2D',
      accent: '#FF9E5E',
    },
    accentShape: 'wave',
  },
  {
    palette: {
      from: '#EFF7FF',
      to: '#DCEAFF',
      chipBg: 'rgba(237, 246, 255, 0.88)',
      chipText: '#356CA8',
      bubbleBg: 'rgba(255, 255, 255, 0.74)',
      iconColor: '#3B75B6',
      accent: '#69A7E8',
    },
    accentShape: 'ring',
  },
  {
    palette: {
      from: '#EEFDF6',
      to: '#D7F7E8',
      chipBg: 'rgba(236, 252, 244, 0.88)',
      chipText: '#2D8A64',
      bubbleBg: 'rgba(255, 255, 255, 0.74)',
      iconColor: '#318E68',
      accent: '#5CBF97',
    },
    accentShape: 'beam',
  },
  {
    palette: {
      from: '#F7F2FF',
      to: '#EBDDFF',
      chipBg: 'rgba(246, 241, 255, 0.88)',
      chipText: '#7552A6',
      bubbleBg: 'rgba(255, 255, 255, 0.74)',
      iconColor: '#805AB3',
      accent: '#AA83DD',
    },
    accentShape: 'ring',
  },
  {
    palette: {
      from: '#FFF5F3',
      to: '#FFE1DB',
      chipBg: 'rgba(255, 242, 240, 0.88)',
      chipText: '#B76457',
      bubbleBg: 'rgba(255, 255, 255, 0.74)',
      iconColor: '#C26C5E',
      accent: '#E58A78',
    },
    accentShape: 'wave',
  },
  {
    palette: {
      from: '#F7FAE8',
      to: '#EAF2C6',
      chipBg: 'rgba(245, 250, 232, 0.88)',
      chipText: '#758D2D',
      bubbleBg: 'rgba(255, 255, 255, 0.74)',
      iconColor: '#809735',
      accent: '#A9BE58',
    },
    accentShape: 'beam',
  },
];

const CATEGORY_THEME_INDEX: Record<number, number> = {
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
};

const CATEGORY_BADGE: Record<number, string> = {
  1: '基础训练',
  2: '口语表达',
  3: '听力强化',
  4: '语法结构',
  5: '考试冲刺',
  6: '阅读提升',
};

const TOPIC_KEYWORDS: Array<{ topic: CoverTopic; badge: string; keywords: string[]; icons: string[] }> = [
  {
    topic: 'dialogue',
    badge: '口语对话',
    keywords: ['口语', '对话', '会话', '交流', '表达', 'speak', 'speaking', 'dialogue', 'conversation'],
    icons: ['solar:chat-round-linear', 'solar:microphone-3-linear', 'solar:users-group-rounded-linear'],
  },
  {
    topic: 'listening',
    badge: '听力训练',
    keywords: ['听力', '听写', '听读', 'audio', 'listen', 'listening', 'dictation'],
    icons: ['solar:headphones-round-sound-linear', 'solar:soundwave-linear', 'solar:music-note-4-linear'],
  },
  {
    topic: 'grammar',
    badge: '语法结构',
    keywords: ['语法', '句型', '时态', '从句', 'grammar', 'tense', 'pattern'],
    icons: ['solar:notebook-bookmark-linear', 'solar:document-text-linear', 'solar:pen-2-linear'],
  },
  {
    topic: 'exam',
    badge: '考试备考',
    keywords: ['考试', '备考', '冲刺', '真题', 'cet', 'ielts', 'toefl', 'exam', 'test'],
    icons: ['solar:clipboard-check-linear', 'solar:medal-star-linear', 'solar:calendar-mark-linear'],
  },
  {
    topic: 'primary',
    badge: '小学同步',
    keywords: ['三年级', '四年级', '五年级', '六年级', '人教', '小学', 'pep', 'primary'],
    icons: ['solar:book-linear', 'solar:backpack-linear', 'solar:planet-linear'],
  },
  {
    topic: 'vocabulary',
    badge: '词汇积累',
    keywords: ['词汇', '单词', '词根', 'vocab', 'vocabulary', 'word'],
    icons: ['solar:book-2-linear', 'solar:text-square-linear', 'solar:dictionary-minimalistic-linear'],
  },
  {
    topic: 'reading',
    badge: '阅读理解',
    keywords: ['阅读', '绘本', '文章', 'reading', 'story', 'passage'],
    icons: ['solar:book-bookmark-linear', 'solar:file-text-linear', 'solar:glasses-linear'],
  },
  {
    topic: 'general',
    badge: '综合训练',
    keywords: [],
    icons: ['solar:book-linear', 'solar:star-circle-linear', 'solar:lightbulb-linear'],
  },
];

function hashText(input: string) {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function detectTopic(title: string) {
  const lower = title.toLowerCase();
  for (const item of TOPIC_KEYWORDS) {
    if (item.keywords.some((keyword) => lower.includes(keyword.toLowerCase()))) {
      return item;
    }
  }
  return TOPIC_KEYWORDS[TOPIC_KEYWORDS.length - 1];
}

function resolveTheme(categoryId: number | null | undefined, title: string) {
  if (typeof categoryId === 'number' && Number.isFinite(categoryId)) {
    const mapped = CATEGORY_THEME_INDEX[categoryId];
    if (typeof mapped === 'number') return THEME_POOL[mapped];
    return THEME_POOL[Math.abs(categoryId) % THEME_POOL.length];
  }
  return THEME_POOL[hashText(title) % THEME_POOL.length];
}

export function resolveCourseCoverDesign(title: string, categoryId?: number | null): CourseCoverDesign {
  const topic = detectTopic(title);
  const theme = resolveTheme(categoryId, title);
  const badge =
    typeof categoryId === 'number' && Number.isFinite(categoryId) && CATEGORY_BADGE[categoryId]
      ? CATEGORY_BADGE[categoryId]
      : topic.badge;

  return {
    badge,
    accentShape: theme.accentShape,
    icons: topic.icons,
    palette: theme.palette,
  };
}
