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

export const GRAMMAR_ROLE_STYLE_MAP: Record<GrammarUnitRole, { background: string; border: string; text: string }> = {
  subject: { background: 'rgba(59, 130, 246, 0.13)', border: 'rgba(59, 130, 246, 0.26)', text: '#1d4ed8' },
  predicate: { background: 'rgba(34, 197, 94, 0.14)', border: 'rgba(34, 197, 94, 0.28)', text: '#15803d' },
  object: { background: 'rgba(249, 115, 22, 0.15)', border: 'rgba(249, 115, 22, 0.3)', text: '#c2410c' },
  predicative: { background: 'rgba(168, 85, 247, 0.14)', border: 'rgba(168, 85, 247, 0.28)', text: '#7e22ce' },
  complement: { background: 'rgba(236, 72, 153, 0.13)', border: 'rgba(236, 72, 153, 0.26)', text: '#be185d' },
  attributive: { background: 'rgba(20, 184, 166, 0.13)', border: 'rgba(20, 184, 166, 0.26)', text: '#0f766e' },
  adverbial: { background: 'rgba(234, 179, 8, 0.16)', border: 'rgba(234, 179, 8, 0.32)', text: '#a16207' },
  appositive: { background: 'rgba(14, 165, 233, 0.13)', border: 'rgba(14, 165, 233, 0.26)', text: '#0369a1' },
  conjunction: { background: 'rgba(99, 102, 241, 0.13)', border: 'rgba(99, 102, 241, 0.26)', text: '#4338ca' },
  interjection: { background: 'rgba(244, 63, 94, 0.13)', border: 'rgba(244, 63, 94, 0.26)', text: '#be123c' },
  omittedSubject: { background: 'rgba(100, 116, 139, 0.13)', border: 'rgba(100, 116, 139, 0.26)', text: '#475569' },
  fixedExpression: { background: 'rgba(6, 182, 212, 0.13)', border: 'rgba(6, 182, 212, 0.26)', text: '#0e7490' },
  clause: { background: 'rgba(132, 204, 22, 0.14)', border: 'rgba(132, 204, 22, 0.28)', text: '#4d7c0f' },
  other: { background: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.28)', text: '#475569' },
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
