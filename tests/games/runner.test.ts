import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jumpRunner, maximumRunnerSpeed, minimumRunnerGap, newRunner, runnerScene, RUNNER, runnerScore, stepRunner, type RunnerState } from '../../src/scripts/games/runner-physics';
import { readRunnerBest } from '../../src/scripts/games/runner-record';
import { RunnerRound, type RunnerResult } from '../../src/scripts/games/runner-round';

function advance(state: RunnerState, seconds: number): RunnerState {
  let result = state;
  for (let time = 0; time < seconds; time += 1 / 120) result = stepRunner(result, Math.min(1 / 120, seconds - time), () => .5);
  return result;
}

test('a jump clears a book, disallows a second jump and lands exactly on the paper', () => {
  const start = newRunner(900);
  const jumping = jumpRunner(start);
  assert.equal(start.velocity, 0, 'the original world is not mutated');
  assert.equal(jumpRunner(jumping), jumping, 'held and repeated input cannot add an air jump');
  const top = advance(jumping, RUNNER.jumpSpeed / RUNNER.gravity);
  assert.ok(top.jumpHeight > 100 && top.jumpHeight < 115);
  const landed = advance(top, .6);
  assert.equal(landed.jumpHeight, 0);
  assert.equal(landed.velocity, 0);
});

test('a ground collision ends the run once and future ticks cannot change the score', () => {
  const state = newRunner(900);
  state.obstacles.push({ id: 0, x: state.playerX + 10, width: 30, height: 37, kind: 'book', used: false });
  const collided = stepRunner(state, .05);
  assert.equal(collided.over, true);
  assert.equal(state.over, false, 'the input and its obstacle are preserved');
  assert.equal(state.obstacles[0]!.x, state.playerX + 10);
  assert.equal(stepRunner(collided, .1), collided);
});

test('the player can pass over an obstacle while airborne', () => {
  const state = newRunner(900);
  state.jumpHeight = 85;
  state.obstacles.push({ id: 0, x: state.playerX + 10, width: 30, height: 37, kind: 'book', used: false });
  assert.equal(stepRunner(state, .05).over, false);
});

test('a paper fold gives one helpful bounce rather than killing the player', () => {
  const state = newRunner(900);
  state.obstacles.push({ id: 0, x: state.playerX + 10, width: 42, height: 18, kind: 'fold', used: false });
  const bounced = stepRunner(state, 1 / 120);
  assert.equal(bounced.over, false);
  assert.ok(bounced.velocity > RUNNER.jumpSpeed);
  assert.equal(bounced.obstacles[0]!.used, true);
  const next = stepRunner(bounced, 1 / 120);
  assert.ok(next.velocity < bounced.velocity, 'overlap does not relaunch every frame');
});

test('inspiration is collected once and contributes 25 points', () => {
  const state = newRunner(900);
  state.inspirations.push({ id: 1, x: state.playerX + 10, y: 20, taken: false });
  const collected = stepRunner(state, .01);
  assert.equal(collected.collected, 1);
  assert.equal(collected.inspirations.length, 0);
  assert.equal(collected.score, 25);
  assert.equal(stepRunner(collected, .01).collected, 1);
  assert.equal(runnerScore(120, 2), 60);
});

test('the opening grants time to react and speed is capped for small screens', () => {
  const state = advance(newRunner(320), 1);
  assert.equal(state.obstacles.length, 0);
  assert.ok(state.speed > RUNNER.initialSpeed);
  assert.ok(maximumRunnerSpeed(320) < maximumRunnerSpeed(1000));
  assert.ok(minimumRunnerGap(420) / 420 > 2 * RUNNER.jumpSpeed / RUNNER.gravity + .5);
});

test('generated hazards remain jumpable for sustained desktop and mobile play', () => {
  for (const width of [320, 900]) {
    let state = newRunner(width);
    for (let frame = 0; frame < 120 * 120; frame++) {
      const next = state.obstacles.find(obstacle => obstacle.kind !== 'fold' && obstacle.x + obstacle.width > state.playerX);
      if (next && next.x - state.playerX < state.speed * .29 + 20 && state.jumpHeight === 0) state = jumpRunner(state);
      state = stepRunner(state, 1 / 120, () => .4);
      assert.equal(state.over, false, `reachable jump failed at ${state.elapsed.toFixed(2)} seconds on width ${width}`);
    }
    assert.ok(state.collected > 10);
    assert.ok(state.score > 1000);
    assert.equal(state.speed, maximumRunnerSpeed(width));
  }
});

test('a fresh run removes all previous score, hazards, jump and collection state', () => {
  let used = advance(jumpRunner(newRunner(900)), .4);
  used = { ...used, score: 250, collected: 3, over: true };
  const reset = newRunner(used.width, used.height);
  assert.equal(reset.score, 0);
  assert.equal(reset.collected, 0);
  assert.equal(reset.over, false);
  assert.equal(reset.jumpHeight, 0);
  assert.deepEqual(reset.obstacles, []);
  assert.deepEqual(reset.inspirations, []);
});

test('one round controls pause, resume, collision settlement and a reset', () => {
  const round = new RunnerRound(390, 280);
  round.advance(.05);
  assert.equal(round.world.elapsed, 0);
  assert.equal(round.start(), true);
  round.advance(.05);
  assert.equal(round.resize(800, 320), true);
  assert.equal(round.phase, 'paused');
  const pausedAt = round.world.elapsed;
  round.advance(.05);
  assert.equal(round.world.elapsed, pausedAt);
  round.start();
  let result: RunnerResult | undefined;
  for (let frame = 0; frame < 240 && !result; frame++) result = round.advance(.05, () => .4);
  assert.ok(result && result.score > 0);
  assert.equal(round.phase, 'over');
  assert.equal(round.result, result);
  assert.equal(round.advance(.05), undefined);
  assert.equal(round.result, result);
  round.reset();
  assert.equal(round.phase, 'idle');
  assert.equal(round.result, undefined);
  assert.equal(round.world.score, 0);
});

test('only a finite nonnegative integer is accepted as a saved personal record', () => {
  assert.equal(readRunnerBest('{"best":125}'), 125);
  for (const value of [null, '', '{broken', '{}', '{"best":-1}', '{"best":1.5}', '{"best":"999"}', '{"best":1e100}', 'null']) {
    assert.equal(readRunnerBest(value), 0, String(value));
  }
});

test('paper chapters rotate through three readable scenes without changing physics bounds', () => {
  assert.equal(runnerScene(0), 'margin');
  assert.equal(runnerScene(9.99), 'margin');
  assert.equal(runnerScene(10), 'library');
  assert.equal(runnerScene(20), 'night');
  assert.equal(runnerScene(30), 'margin');
});

test('sustained runs eventually include the new note obstacle', () => {
  let sawNote = false;
  let state = { ...newRunner(900), playerX: -1000 };
  for (let frame = 0; frame < 120 * 16; frame++) {
    state = stepRunner(state, 1 / 120, () => .5);
    sawNote ||= state.obstacles.some(obstacle => obstacle.kind === 'note');
  }
  assert.equal(sawNote, true);
});
