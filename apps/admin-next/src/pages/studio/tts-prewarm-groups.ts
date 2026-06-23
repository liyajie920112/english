export interface TtsPrewarmGroup {
  index: number;
  label: string;
  itemKeys: string[];
}

export function buildTtsPrewarmGroups<T extends { key: string }>(
  rows: T[],
  size = 5,
): TtsPrewarmGroup[] {
  const safeSize = Math.max(1, Math.floor(size));
  const groups: TtsPrewarmGroup[] = [];

  for (let start = 0; start < rows.length; start += safeSize) {
    const index = Math.floor(start / safeSize);
    groups.push({
      index,
      label: `第 ${index + 1} 组`,
      itemKeys: rows.slice(start, start + safeSize).map((row) => row.key),
    });
  }

  return groups;
}

export function removeSuccessfulTtsSelections(
  selectedKeys: string[],
  successKeys: string[],
) {
  const successKeySet = new Set(successKeys);
  return selectedKeys.filter((key) => !successKeySet.has(key));
}
