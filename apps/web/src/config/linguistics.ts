import {
  GRAMMAR_UNIT_ROLE_NAME_MAP,
  SPACY_ENT_TYPE_NAME_MAP,
  SPACY_POS_NAME_MAP,
  SPACY_TAG_NAME_MAP,
} from '@english/schemas';
import type { GrammarUnitRole } from '../api/types';

export const POS_NAME_MAP = SPACY_POS_NAME_MAP;
export const TAG_NAME_MAP = SPACY_TAG_NAME_MAP;
export const ENT_TYPE_NAME_MAP = SPACY_ENT_TYPE_NAME_MAP;
export const GRAMMAR_ROLE_NAME_MAP = GRAMMAR_UNIT_ROLE_NAME_MAP;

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

export const GRAMMAR_ROLE_STYLE_MAP: Record<
  GrammarUnitRole,
  { background: string; border: string; text: string; accent: string }
> = {
  subject: { background: '#e9f3ff', border: '#b7d6ff', text: '#1d4ed8', accent: '#5da2ff' },
  predicate: { background: '#e8f9ef', border: '#bcebd0', text: '#15803d', accent: '#43c97a' },
  object: { background: '#fff4e8', border: '#ffd8b0', text: '#c2410c', accent: '#ffb35f' },
  predicative: { background: '#f2edff', border: '#d9c9ff', text: '#7e22ce', accent: '#a98dff' },
  complement: { background: '#ffeef7', border: '#ffcce6', text: '#be185d', accent: '#ff85c4' },
  attributive: { background: '#e9fbf7', border: '#bcefe4', text: '#0f766e', accent: '#4ecfbc' },
  adverbial: { background: '#fff9e8', border: '#f5e3aa', text: '#a16207', accent: '#e7c45a' },
  appositive: { background: '#eaf8ff', border: '#bfe9ff', text: '#0369a1', accent: '#66c7f6' },
  conjunction: { background: '#eeefff', border: '#ccd0ff', text: '#4338ca', accent: '#8f93ff' },
  interjection: { background: '#fff0f3', border: '#ffd1da', text: '#be123c', accent: '#ff8ea7' },
  omittedSubject: { background: '#f2f5f9', border: '#d4dde8', text: '#475569', accent: '#9aa9bc' },
  fixedExpression: { background: '#e9faff', border: '#bdefff', text: '#0e7490', accent: '#5fd0f2' },
  clause: { background: '#f1fbe6', border: '#d2edaa', text: '#4d7c0f', accent: '#9acc55' },
  other: { background: '#f3f5f8', border: '#d6dde6', text: '#475569', accent: '#9aa9bc' },
};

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

export function resolveGrammarRoleName(role?: string | null) {
  if (!role) return '';
  return GRAMMAR_ROLE_NAME_MAP[role as keyof typeof GRAMMAR_ROLE_NAME_MAP] || '';
}

export function resolveGrammarRoleStyle(role?: GrammarUnitRole | null) {
  return GRAMMAR_ROLE_STYLE_MAP[role || 'other'] || GRAMMAR_ROLE_STYLE_MAP.other;
}
