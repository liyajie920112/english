import { SPACY_ENT_TYPE_NAME_MAP, SPACY_POS_NAME_MAP, SPACY_TAG_NAME_MAP } from '@english/schemas';

export const POS_NAME_MAP = SPACY_POS_NAME_MAP;
export const TAG_NAME_MAP = SPACY_TAG_NAME_MAP;
export const ENT_TYPE_NAME_MAP = SPACY_ENT_TYPE_NAME_MAP;

export const POS_UNDERLINE_COLOR_MAP: Record<string, string> = {
  VERB: '#2563eb',
  AUX: '#e879f9',
  NOUN: '#16a34a',
  PROPN: '#2dd4bf',
  PRON: '#f59e0b',
  ADJ: '#c026d3',
  ADV: '#db2777',
  ADP: '#ef4444',
  PART: '#ea580c',
  DET: '#ca8a04',
  NUM: '#65a30d',
  CCONJ: '#06b6d4',
  SCONJ: '#8b5cf6',
  INTJ: '#e11d48',
  PUNCT: '#94a3b8',
  SYM: '#64748b',
  X: '#475569',
  SPACE: '#cbd5e1',
};

const DEFAULT_POS_UNDERLINE_COLOR = '#0ea5e9';

export function resolvePosName(pos?: string | null) {
  if (!pos) return '';
  return POS_NAME_MAP[pos as keyof typeof POS_NAME_MAP] || '';
}

export function resolvePosUnderlineColor(pos?: string | null) {
  if (!pos) return DEFAULT_POS_UNDERLINE_COLOR;
  return POS_UNDERLINE_COLOR_MAP[pos] || DEFAULT_POS_UNDERLINE_COLOR;
}

export function resolveTagName(tag?: string | null) {
  if (!tag) return '';
  return TAG_NAME_MAP[tag as keyof typeof TAG_NAME_MAP] || '';
}

export function resolveEntTypeName(entType?: string | null) {
  if (!entType) return '';
  return ENT_TYPE_NAME_MAP[entType as keyof typeof ENT_TYPE_NAME_MAP] || '';
}
