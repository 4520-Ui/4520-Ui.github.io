/** Small, deterministic runner world. Distances are logical canvas pixels. */
export const RUNNER = {
  gravity: 1800,
  jumpSpeed: 630,
  playerWidth: 28,
  playerHeight: 48,
  groundInset: 48,
  initialSpeed: 185,
  acceleration: 3.8,
} as const;

export type ObstacleKind = 'book' | 'tape' | 'fold' | 'note';
export type RunnerScene = 'margin' | 'library' | 'night';
export interface RunnerObstacle {
  id: number;
  x: number;
  width: number;
  height: number;
  kind: ObstacleKind;
  used: boolean;
}
export interface Inspiration { id: number; x: number; y: number; taken: boolean }
export interface RunnerState {
  width: number;
  height: number;
  playerX: number;
  jumpHeight: number;
  velocity: number;
  distance: number;
  elapsed: number;
  speed: number;
  score: number;
  collected: number;
  over: boolean;
  obstacles: RunnerObstacle[];
  inspirations: Inspiration[];
  untilSpawn: number;
  sequence: number;
}

export function newRunner(width: number, height = 320): RunnerState {
  const worldWidth = Math.max(320, width);
  return {
    width: worldWidth, height, playerX: Math.min(104, worldWidth * .2),
    jumpHeight: 0, velocity: 0, distance: 0, elapsed: 0,
    speed: RUNNER.initialSpeed, score: 0, collected: 0, over: false,
    obstacles: [], inspirations: [], untilSpawn: 1.5, sequence: 0,
  };
}

export function runnerScene(elapsed: number): RunnerScene {
  const page = Math.floor(Math.max(0, elapsed) / 10) % 3;
  return page === 1 ? 'library' : page === 2 ? 'night' : 'margin';
}

export function jumpRunner(state: RunnerState): RunnerState {
  if (state.over || state.jumpHeight > .01 || state.velocity !== 0) return state;
  return { ...state, velocity: RUNNER.jumpSpeed };
}

/** A complete jump plus reaction time, measured between successive hazards. */
export function minimumRunnerGap(speed: number): number {
  return speed * (2 * RUNNER.jumpSpeed / RUNNER.gravity + .5) + 52;
}

export function maximumRunnerSpeed(width: number): number {
  // Small screens retain enough preview time to react to an entering obstacle.
  return Math.min(420, Math.max(RUNNER.initialSpeed, width * .5 + 65));
}

export function runnerScore(distance: number, collected: number): number {
  return Math.floor(distance / 12) + collected * 25;
}

function overlaps(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function addObstacle(state: RunnerState, random: () => number): void {
  const n = state.sequence++;
  const kind: ObstacleKind = n % 7 === 5 ? 'note' : n % 5 === 3 ? 'fold' : n % 2 === 0 ? 'book' : 'tape';
  const width = kind === 'book' ? 30 : kind === 'tape' ? 34 : kind === 'note' ? 48 : 42;
  const height = kind === 'book' ? 37 : kind === 'tape' ? 25 : kind === 'note' ? 32 : 18;
  const x = state.width + 40;
  state.obstacles.push({ id: n, x, width, height, kind, used: false });
  // A star above each obstacle rewards a well-timed jump; a fold has a higher arc.
  state.inspirations.push({ id: n, x: x + width / 2, y: kind === 'fold' ? 106 : 79, taken: false });
  const safeRandom = Math.min(1, Math.max(0, random()));
  state.untilSpawn = minimumRunnerGap(state.speed) / state.speed + .25 + safeRandom * .45;
}

export function stepRunner(original: RunnerState, seconds: number, random: () => number = Math.random): RunnerState {
  if (original.over || seconds <= 0 || !Number.isFinite(seconds)) return original;
  const state: RunnerState = {
    ...original,
    obstacles: original.obstacles.map(obstacle => ({ ...obstacle })),
    inspirations: original.inspirations.map(star => ({ ...star })),
  };
  let remaining = Math.min(seconds, .1);
  while (remaining > 0 && !state.over) {
    const dt = Math.min(remaining, 1 / 240);
    remaining -= dt;
    state.elapsed += dt;
    state.speed = Math.min(maximumRunnerSpeed(state.width), RUNNER.initialSpeed + state.elapsed * RUNNER.acceleration);
    const travel = state.speed * dt;
    state.distance += travel;
    if (state.velocity !== 0 || state.jumpHeight > 0) {
      state.jumpHeight = Math.max(0, state.jumpHeight + state.velocity * dt - RUNNER.gravity * dt * dt / 2);
      state.velocity -= RUNNER.gravity * dt;
      if (state.jumpHeight === 0) state.velocity = 0;
    }
    state.untilSpawn -= dt;
    if (state.untilSpawn <= 0) addObstacle(state, random);
    for (const obstacle of state.obstacles) {
      obstacle.x -= travel;
      const horizontal = obstacle.x < state.playerX + RUNNER.playerWidth && obstacle.x + obstacle.width > state.playerX;
      if (!horizontal) continue;
      if (obstacle.kind === 'fold') {
        if (!obstacle.used && state.jumpHeight < 8 && state.velocity <= 0) {
          state.velocity = RUNNER.jumpSpeed * 1.08;
          obstacle.used = true;
        }
      } else if (overlaps(state.playerX + 4, state.jumpHeight, RUNNER.playerWidth - 8, RUNNER.playerHeight - 6,
        obstacle.x + 3, 0, obstacle.width - 6, obstacle.height - 4)) {
        state.over = true;
      }
    }
    for (const star of state.inspirations) {
      star.x -= travel;
      if (!star.taken && overlaps(state.playerX - 6, state.jumpHeight - 5, RUNNER.playerWidth + 12, RUNNER.playerHeight + 10,
        star.x - 10, star.y - 10, 20, 20)) {
        star.taken = true;
        state.collected++;
      }
    }
    state.obstacles = state.obstacles.filter(obstacle => obstacle.x + obstacle.width > -20);
    state.inspirations = state.inspirations.filter(star => !star.taken && star.x > -20);
    state.score = runnerScore(state.distance, state.collected);
  }
  return state;
}

export function readRunnerBest(value: string | null): number {
  try {
    const best: unknown = JSON.parse(value || 'null')?.best;
    return typeof best === 'number' && Number.isSafeInteger(best) && best >= 0 && best <= 1_000_000_000 ? best : 0;
  } catch { return 0; }
}
