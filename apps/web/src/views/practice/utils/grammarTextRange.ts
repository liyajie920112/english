export type TextRange = {
  start: number;
  end: number;
};

function normalizeApostrophes(value: string) {
  return value.replace(/[’‘]/g, "'");
}

function isWordCharacter(value: string | undefined) {
  return Boolean(value && /[\p{L}\p{N}]/u.test(value));
}

function isTokenCharacter(value: string | undefined) {
  return Boolean(value && /[\p{L}\p{N}']/u.test(value));
}

function hasValidBoundaries(source: string, needle: string, start: number, end: number) {
  const first = needle[0];
  const last = needle[needle.length - 1];
  const requiresStartBoundary = Boolean(first && /[\p{L}\p{N}]/u.test(first));
  const requiresEndBoundary = Boolean(last && /[\p{L}\p{N}]/u.test(last));

  if (requiresStartBoundary && isWordCharacter(source[start - 1])) return false;
  if (requiresEndBoundary && isWordCharacter(source[end])) return false;
  return true;
}

export function findFlexibleTextRange(source: string, needle: string, start = 0): TextRange | null {
  const rawNeedle = needle.trim();
  if (!rawNeedle) return null;

  const normalizedSource = normalizeApostrophes(source).toLowerCase();
  const normalizedNeedle = normalizeApostrophes(rawNeedle).toLowerCase();
  let directIndex = normalizedSource.indexOf(normalizedNeedle, start);
  while (directIndex >= 0) {
    const end = directIndex + normalizedNeedle.length;
    if (hasValidBoundaries(normalizedSource, normalizedNeedle, directIndex, end)) {
      return { start: directIndex, end };
    }
    directIndex = normalizedSource.indexOf(normalizedNeedle, directIndex + 1);
  }

  const pattern = normalizeApostrophes(rawNeedle)
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  const matcher = new RegExp(pattern, 'gi');
  const searchableSource = normalizeApostrophes(source);
  matcher.lastIndex = start;

  for (const match of searchableSource.matchAll(matcher)) {
    if (match.index === undefined || !match[0]) continue;
    const rangeStart = match.index;
    const rangeEnd = rangeStart + match[0].length;
    if (hasValidBoundaries(searchableSource, rawNeedle, rangeStart, rangeEnd)) {
      return { start: rangeStart, end: rangeEnd };
    }
  }
  return null;
}

export function findAllFlexibleTextRanges(source: string, needle: string) {
  const ranges: TextRange[] = [];
  let cursor = 0;

  while (cursor <= source.length) {
    const range = findFlexibleTextRange(source, needle, cursor);
    if (!range) break;
    ranges.push(range);
    cursor = Math.max(range.end, cursor + 1);
  }

  return ranges;
}

export function hasStrictTokenBoundaries(source: string, needle: string, range: TextRange) {
  const normalizedSource = normalizeApostrophes(source);
  const normalizedNeedle = normalizeApostrophes(needle).trim();
  const first = normalizedNeedle[0];
  const last = normalizedNeedle[normalizedNeedle.length - 1];
  const requiresStartBoundary = Boolean(first && /[\p{L}\p{N}]/u.test(first));
  const requiresEndBoundary = Boolean(last && /[\p{L}\p{N}]/u.test(last));

  if (requiresStartBoundary && isTokenCharacter(normalizedSource[range.start - 1])) return false;
  if (requiresEndBoundary && isTokenCharacter(normalizedSource[range.end])) return false;
  return true;
}
