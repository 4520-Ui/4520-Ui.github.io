export const RUNNER_RECORD_KEY = 'leo.paper-run.v1';

export function readRunnerBest(value: string | null): number {
  try {
    const best: unknown = JSON.parse(value || 'null')?.best;
    return typeof best === 'number' && Number.isSafeInteger(best) && best >= 0 && best <= 1_000_000_000 ? best : 0;
  } catch { return 0; }
}

export function loadRunnerBest(): number {
  try { return readRunnerBest(localStorage.getItem(RUNNER_RECORD_KEY)); }
  catch { return 0; }
}

export async function saveRunnerResult(score: number, knownBest: number) {
  const update = () => {
    let previousBest = knownBest;
    try {
      const storedBest = readRunnerBest(localStorage.getItem(RUNNER_RECORD_KEY));
      previousBest = Math.max(previousBest, storedBest);
      const best = Math.max(score, previousBest);
      if (best > storedBest) localStorage.setItem(RUNNER_RECORD_KEY, JSON.stringify({ best }));
      return { best, isRecord: score > previousBest, saved: true };
    } catch {
      return { best: Math.max(score, previousBest), isRecord: score > previousBest, saved: false };
    }
  };

  // Hold the lock over both the read and write so another tab cannot commit a stale result.
  try {
    if (navigator.locks) return await navigator.locks.request(RUNNER_RECORD_KEY, update);
  } catch {
    // On hosts that cannot grant a lock, still read the newest score before saving.
  }
  return update();
}
