export function resolveBrowserTtsPlaybackRate(rateLevel: number) {
  const normalizedLevel = Number.isFinite(rateLevel)
    ? Math.max(-2, Math.min(2, rateLevel))
    : 0;
  return 1 + normalizedLevel * 0.125;
}
