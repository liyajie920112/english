export function calculateUnsyncedPracticeSeconds(elapsedSeconds: number, lastPersistedElapsedSeconds: number) {
  return Math.max(0, elapsedSeconds - lastPersistedElapsedSeconds);
}
