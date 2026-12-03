import { jumpRunner, newRunner, stepRunner, type RunnerState } from './runner-physics';

export type RunnerPhase = 'idle' | 'playing' | 'paused' | 'over';
export type RunnerResult = Readonly<{ score: number; collected: number }>;

export class RunnerRound {
  private state: RunnerState;
  private status: RunnerPhase = 'idle';
  private completed?: RunnerResult;

  constructor(width: number, height: number) {
    this.state = newRunner(width, height);
  }

  get world(): Readonly<RunnerState> { return this.state; }
  get phase(): RunnerPhase { return this.status; }
  get result(): RunnerResult | undefined { return this.completed; }

  start(): boolean {
    if (this.status === 'playing') return false;
    if (this.status === 'over') this.reset();
    this.status = 'playing';
    return true;
  }

  pause(): boolean {
    if (this.status !== 'playing') return false;
    this.status = 'paused';
    this.state = { ...this.state, jumpBufferedUntil: 0 };
    return true;
  }

  reset(): void {
    this.state = newRunner(this.state.width, this.state.height);
    this.status = 'idle';
    this.completed = undefined;
  }

  jump(): void {
    if (this.status === 'playing') this.state = jumpRunner(this.state);
  }

  resize(width: number, height: number): boolean {
    const fresh = newRunner(width, height);
    if (this.state.width === fresh.width && this.state.height === fresh.height) return false;
    this.pause();
    const previous = this.state;
    const { playerX } = fresh;
    const scale = fresh.width / previous.width;
    const scaledX = (x: number) => playerX + (x - previous.playerX) * scale;
    this.state = {
      ...previous, width: fresh.width, height: fresh.height, playerX,
      obstacles: previous.obstacles.map(obstacle => ({ ...obstacle, x: scaledX(obstacle.x) })),
      inspirations: previous.inspirations.map(star => ({ ...star, x: scaledX(star.x) })),
    };
    return true;
  }

  advance(seconds: number, random?: () => number): RunnerResult | undefined {
    if (this.status !== 'playing') return;
    this.state = stepRunner(this.state, Math.min(seconds, .05), random);
    if (!this.state.over) return;
    this.status = 'over';
    this.completed = { score: this.state.score, collected: this.state.collected };
    return this.completed;
  }
}
