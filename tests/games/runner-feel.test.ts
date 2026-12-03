import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { RUNNER, jumpRunner, newRunner, stepRunner, type RunnerState } from '../../src/scripts/games/runner-physics';
import { RunnerRound } from '../../src/scripts/games/runner-round';

function advance(state: RunnerState, seconds: number) {
  for (let left = seconds; left > 1e-8; left -= 1 / 120) {
    state = stepRunner(state, Math.min(left, 1 / 120), () => .5);
  }
  return state;
}

test('a late tap queues one ground jump, while an early tap expires', () => {
  const jump = jumpRunner(newRunner(390));
  const late = jumpRunner(advance(jump, .64));
  const rebound = advance(late, .12);
  assert.ok(rebound.velocity > 0 && rebound.jumpHeight > 0);
  const landed = advance(rebound, .75);
  assert.equal(landed.velocity, 0);
  assert.equal(landed.jumpHeight, 0);

  const early = jumpRunner(advance(jump, .43));
  assert.equal(advance(early, .34).jumpHeight, 0);
});

test('pausing, resizing or resetting cannot replay a buffered jump', () => {
  for (const interruption of ['pause', 'resize', 'reset']) {
    const round = new RunnerRound(390, 280);
    round.start();
    round.jump();
    for (let i = 0; i < 77; i++) round.advance(1 / 120);
    round.jump();
    if (interruption === 'resize') round.resize(400, 280);
    else if (interruption === 'reset') round.reset();
    else round.pause();
    round.start();
    for (let i = 0; i < 30; i++) round.advance(1 / 120);
    assert.equal(round.world.jumpHeight, 0, interruption);
    assert.equal(round.world.velocity, 0, interruption);
  }
});

test('one visible book-and-fold passage supports a safe clear and a timed three-star arc', () => {
  for (const width of [320, 900]) {
    for (const elapsed of [0, 90]) {
      let start = newRunner(width, 280);
      start.elapsed = elapsed;
      start.sequence = 3;
      start.untilSpawn = 0;
      start = stepRunner(start, 1 / 240, () => .5);
      const fold = start.obstacles.find(obstacle => obstacle.kind === 'fold')!;
      const book = start.obstacles.find(obstacle => obstacle.kind === 'book')!;
      assert.ok(book && fold && book.x < fold.x);
      assert.equal(start.inspirations.length, 3);
      const flight = 2 * RUNNER.jumpSpeed / RUNNER.gravity;

      for (const bonus of [false, true]) {
        let state = start;
        let jumped = false;
        let boosted = false;
        let bufferedBeforeFold = false;
        const foot = state.playerX + RUNNER.playerWidth / 2;
        for (let tick = 0; tick < 120 * 15; tick++) {
          const ramp = state.obstacles.find(obstacle => obstacle.id === fold.id);
          if (!ramp) break;
          const target = bonus ? ramp.x + ramp.width / 2 : ramp.x - 25;
          if (!jumped && target - foot <= state.speed * flight) {
            assert.ok(ramp.x < width && state.inspirations[0]!.x < width, 'reward is visible before take-off');
            state = jumpRunner(state);
            jumped = true;
          }
          if (bonus && jumped && !bufferedBeforeFold && state.velocity < 0 && state.jumpHeight < 25) {
            state = jumpRunner(state);
            bufferedBeforeFold = true;
          }
          state = stepRunner(state, 1 / 120, () => .5);
          boosted ||= state.obstacles.some(obstacle => obstacle.id === fold.id && obstacle.used);
          assert.equal(state.over, false, 'both routes clear the same book');
        }
        assert.ok(jumped);
        assert.equal(boosted, bonus);
        if (bonus) {
          state = advance(state, .34);
          assert.equal(state.collected, 3);
        }
      }
    }
  }
});
