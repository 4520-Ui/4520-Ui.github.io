/** Small, deterministic runner world. Distances are logical canvas pixels. */
export const RUNNER = {
  gravity: 1800,
  jumpSpeed: 630,
  jumpBufferSeconds: .12,
  foldJumpSpeed: 680,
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
  landingOnly?: boolean;
}
export interface Inspiration { id: number; x: number; y: number; taken: boolean }
export interface RunnerState {
  width: number;
  height: number;
  playerX: number;
  jumpHeight: number;
  velocity: number;
  jumpBufferedUntil: number;
  landedAt: number;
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
    jumpHeight: 0, velocity: 0, jumpBufferedUntil: 0, landedAt: -1, distance: 0, elapsed: 0,
    speed: RUNNER.initialSpeed, score: 0, collected: 0, over: false,
    obstacles: [], inspirations: [], untilSpawn: 1.5, sequence: 0,
  };
}

export function runnerScene(elapsed: number): RunnerScene {
  const page = Math.floor(Math.max(0, elapsed) / 10) % 3;
  return page === 1 ? 'library' : page === 2 ? 'night' : 'margin';
}

export function jumpRunner(state: RunnerState): RunnerState {
  if (state.over) return state;
  if (state.velocity < 0) return { ...state, jumpBufferedUntil: state.elapsed + RUNNER.jumpBufferSeconds };
  if (state.jumpHeight > .01 || state.velocity !== 0) return state;
  return { ...state, velocity: RUNNER.jumpSpeed, jumpBufferedUntil: 0 };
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
  const bonusPassage = n % 5 === 3;
  const kind: ObstacleKind = bonusPassage ? 'book' : n % 7 === 5 ? 'note' : n % 2 === 0 ? 'book' : 'tape';
  const width = kind === 'book' ? 30 : kind === 'note' ? 48 : 34;
  const height = kind === 'book' ? 37 : kind === 'note' ? 32 : 25;
  const x = state.width + 40;
  state.obstacles.push({ id: n * 2, x, width, height, kind, used: false });
  if (bonusPassage) {
    // Put a harmless fold beyond the book. Landing on its face opens the higher arc.
    const arrivalSpeed = Math.min(maximumRunnerSpeed(state.width),
      Math.sqrt(state.speed ** 2 + 2 * RUNNER.acceleration * (x - state.playerX)));
    const foldX = x + arrivalSpeed * .4 + 12;
    const foldWidth = 42;
    state.obstacles.push({ id: n * 2 + 1, x: foldX, width: foldWidth, height: 18, kind: 'fold', used: false, landingOnly: true });
    for (const [index, time] of [.15, .32, .49].entries()) {
      const starX = foldX + foldWidth / 2 + arrivalSpeed * time;
      const starY = RUNNER.playerHeight / 2 + RUNNER.foldJumpSpeed * time - RUNNER.gravity * time ** 2 / 2;
      state.inspirations.push({ id: n * 3 + index, x: starX, y: starY, taken: false });
    }
  } else {
    state.inspirations.push({ id: n * 3, x: x + width / 2, y: 126, taken: false });
  }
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
    let landed = false;
    if (state.velocity !== 0 || state.jumpHeight > 0) {
      state.jumpHeight = Math.max(0, state.jumpHeight + state.velocity * dt - RUNNER.gravity * dt * dt / 2);
      state.velocity -= RUNNER.gravity * dt;
      if (state.jumpHeight === 0) {
        state.velocity = 0;
        state.landedAt = state.elapsed;
        landed = true;
      }
    }
    state.untilSpawn -= dt;
    if (state.untilSpawn <= 0) addObstacle(state, random);
    for (const obstacle of state.obstacles) {
      obstacle.x -= travel;
      const horizontal = obstacle.x < state.playerX + RUNNER.playerWidth && obstacle.x + obstacle.width > state.playerX;
      if (!horizontal) continue;
      if (obstacle.kind === 'fold') {
        const footX = state.playerX + RUNNER.playerWidth / 2;
        const hitFold = obstacle.landingOnly
          ? landed && footX >= obstacle.x && footX <= obstacle.x + obstacle.width
          : state.jumpHeight < 8 && state.velocity <= 0;
        if (!obstacle.used && hitFold) {
          state.velocity = RUNNER.foldJumpSpeed;
          state.jumpBufferedUntil = 0;
          obstacle.used = true;
        }
      } else if (overlaps(state.playerX + 4, state.jumpHeight, RUNNER.playerWidth - 8, RUNNER.playerHeight - 6,
        obstacle.x + 3, 0, obstacle.width - 6, obstacle.height - 4)) {
        state.over = true;
      }
    }
    // A fold takes priority over a buffered ground jump on the same landing.
    if (landed && !state.over && state.velocity === 0 && state.jumpBufferedUntil >= state.elapsed) {
      state.velocity = RUNNER.jumpSpeed;
      state.jumpBufferedUntil = 0;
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
