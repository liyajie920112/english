import { SPACY_ENT_TYPE_NAME_MAP, SPACY_POS_NAME_MAP, SPACY_TAG_NAME_MAP } from '@english/schemas';

export const POS_NAME_MAP = SPACY_POS_NAME_MAP;
export const TAG_NAME_MAP = SPACY_TAG_NAME_MAP;
export const ENT_TYPE_NAME_MAP = SPACY_ENT_TYPE_NAME_MAP;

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
