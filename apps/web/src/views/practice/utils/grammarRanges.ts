import type { GrammarUnit } from '../../../api/types';
import { findAllFlexibleTextRanges, findFlexibleTextRange, hasStrictTokenBoundaries } from './grammarTextRange';

export interface GrammarRange {
  start: number;
  end: number;
  unit: GrammarUnit;
  priority: number;
  length: number;
}

export function buildGrammarRanges(sentenceText: string, grammarUnits: GrammarUnit[]) {
  const ranges: GrammarRange[] = [];
  const occurrenceCursorByText = new Map<string, number>();

  for (const unit of [...grammarUnits].filter((item) => item.text?.trim()).sort((a, b) => a.order - b.order)) {
    const key = normalizeGrammarMatchKey(unit.text);
    const match = resolveGrammarUnitRange(sentenceText, unit, occurrenceCursorByText.get(key) || 0);
    if (!match || match.end <= match.start) continue;
    ranges.push({
      ...match,
      unit,
      priority: grammarRangePriority(unit.role),
      length: match.end - match.start,
    });
    occurrenceCursorByText.set(key, match.end);
  }

  return pruneRedundantContractionContainers(ranges).sort(
    (a, b) => b.priority - a.priority || b.length - a.length || a.unit.order - b.unit.order,
  );
}

function resolveGrammarUnitRange(sentenceText: string, unit: GrammarUnit, fallbackStart: number) {
  const allMatches = findAllFlexibleTextRanges(sentenceText, unit.text);
  const preferredMatches = preferStandaloneWordMatches(sentenceText, unit.text, allMatches);
  const occurrence = Number(unit.occurrence || 0);

  if (occurrence > 0) {
    return preferredMatches[occurrence - 1] || allMatches[occurrence - 1] || null;
  }

  return (
    preferredMatches.find((match) => match.start >= fallbackStart) ||
    allMatches.find((match) => match.start >= fallbackStart) ||
    findFlexibleTextRange(sentenceText, unit.text, fallbackStart)
  );
}

function preferStandaloneWordMatches(sentenceText: string, unitText: string, matches: Array<{ start: number; end: number }>) {
  if (!matches.length || /[’']/.test(unitText)) return matches;
  const strictMatches = matches.filter((match) => hasStrictTokenBoundaries(sentenceText, unitText, match));
  return strictMatches.length ? strictMatches : matches;
}

function normalizeGrammarMatchKey(value: string) {
  return value
    .trim()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.,!?;:，。！？；：]+$/g, '')
    .toLowerCase();
}

function grammarRangePriority(role: GrammarUnit['role']) {
  if (role === 'clause' || role === 'other') return 0;
  return 1;
}

function pruneRedundantContractionContainers(ranges: GrammarRange[]) {
  return ranges.filter((range) => !isRedundantContractionContainer(range, ranges));
}

function isRedundantContractionContainer(range: GrammarRange, ranges: GrammarRange[]) {
  if (!/[’']/.test(range.unit.text || '')) return false;

  const children = ranges
    .filter((candidate) => candidate !== range)
    .filter((candidate) => candidate.start >= range.start && candidate.end <= range.end)
    .filter((candidate) => candidate.length < range.length)
    .filter((candidate) => candidate.priority >= range.priority)
    .sort((a, b) => a.start - b.start || a.end - b.end || a.unit.order - b.unit.order);

  if (children.length < 2) return false;

  let cursor = range.start;
  for (const child of children) {
    if (child.start > cursor) return false;
    if (child.end <= cursor) continue;
    cursor = child.end;
    if (cursor >= range.end) return true;
  }

  return false;
}
