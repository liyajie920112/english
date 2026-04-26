import { GRAMMAR_UNIT_ROLE_NAME_MAP, SPACY_ENT_TYPE_NAME_MAP, SPACY_POS_NAME_MAP, SPACY_TAG_NAME_MAP } from '@english/schemas';

export const POS_NAME_MAP = SPACY_POS_NAME_MAP;
export const TAG_NAME_MAP = SPACY_TAG_NAME_MAP;
export const ENT_TYPE_NAME_MAP = SPACY_ENT_TYPE_NAME_MAP;
export const GRAMMAR_ROLE_NAME_MAP = GRAMMAR_UNIT_ROLE_NAME_MAP;

export const POS_OPTIONS = Object.entries(POS_NAME_MAP).map(([value, label]) => ({
  value,
  label: `${label} · ${value}`,
}));

export const TAG_OPTIONS = Object.entries(TAG_NAME_MAP).map(([value, label]) => ({
  value,
  label: `${label} · ${value}`,
}));

export const ENT_TYPE_OPTIONS = Object.entries(ENT_TYPE_NAME_MAP).map(([value, label]) => ({
  value,
  label: `${label} · ${value}`,
}));

export const GRAMMAR_ROLE_OPTIONS = Object.entries(GRAMMAR_ROLE_NAME_MAP).map(([value, label]) => ({
  value,
  label: `${label} · ${value}`,
}));

export function resolvePosName(pos?: string | null) {
  if (!pos) return '';
  return POS_NAME_MAP[pos as keyof typeof POS_NAME_MAP] || '';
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
