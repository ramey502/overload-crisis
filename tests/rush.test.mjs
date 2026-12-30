import assert from 'node:assert/strict';
import test from 'node:test';
import { createRush, FULL, RUSH_DT } from '../src/rush.mjs';
import { playRush } from '../src/rush-play.mjs';
import { rushLayout } from '../src/rush-view.mjs';

test('opening waits for a gesture, then fish lead into the first smash on either side', () => {
  for (const seed of [2, 3]) {
    const g = createRush(seed);
    for (let n = 0; n < 240; n++) g.step();
    assert.equal(g.distance, 0);
    assert.equal(g.time, 0);
    const side = seed % 2 ? 1 : -1;
    g.start();
    while (g.time < 2.15) {
      if (g.time >= .85) g.steer(side * .64);
      g.step();
    }
    assert.ok(g.fish >= FULL);
    assert.equal(g.bursts, 1);
    assert.equal(g.smashes, 1);
    assert.equal(g.lives, 3);
    assert.ok(g.speed > 18);
    assert.ok(g.events.findIndex(e => e.type === 'smash') > g.events.findIndex(e => e.type === 'boost'));
    g.steer(-side);
    for (let i = 0; i < 36; i++) g.step();
    assert.ok(g.x * side < -.49);
  }
});

test('a failed turn costs one heart and never stops steering or travel', () => {
  const g = createRush(515);
  g.start();
  while (g.time < 2.2) g.step();
  assert.equal(g.lives, 2);
  const at = g.distance;
  g.steer(1);
  while (g.time < 2.47) g.step();
  assert.ok(g.x > .6 && g.distance > at);
  assert.ok(g.shield > 0);
  assert.equal(g.events.filter(e => e.type === 'hit').length, 1);
});

test('reproducible routes stay bounded and always have an open lane, even after nightfall', () => {
  for (let seed=0; seed<24; seed++) {
    const g = createRush(seed);
    assert.deepEqual(g.items, createRush(seed).items);
    g.start();
    let furthest = 0;
    const themes = new Set();
    for (let tick = 0; tick < 90 / RUSH_DT && !g.done; tick++) {
      const nearest = g.items.find(b => b.kind === 'block' && !b.taken && !b.checked && b.at>g.distance);
      if (nearest) {
        const obstacles = g.items.filter(b => b.kind === 'block' && nearest.at === b.at);
        const open = [0, .64, -.64].filter(x => obstacles.every(b => Math.abs(b.x-x) >= .4));
        assert.ok(open.length);
        g.steer(open[0]);
      }
      g.step();
      if (tick%60 === 0) {
        assert.ok(g.items.length < 60);
        for (let i=1; i<g.items.length; i++) assert.ok(g.items[i].at>=g.items[i-1].at);
        themes.add(g.theme);
        furthest = Math.max(furthest, g.distance);
        g.events.length = 0;
      }
    }
    assert.ok(furthest > 1000);
    assert.equal(themes.size,3);
  }
});

const sound = { unlock() {}, play() {} };
test('render rate changes neither route nor score, and a paused clock carries no backlog', () => {
  const simulate = fps => {
    const r = playRush({ seed: 79, sound, storage: {} });
    r.steer(0);
    r.frame(0);
    for (let step=1; step<=fps*10; step++) {
      if (step===fps+1) r.steer(.64);
      if (step===fps*4+1) r.steer(-.64);
      r.frame(1000*step/fps);
    }
    const { distance, x, lives, fish, smashes } = r.game;
    r.pause();
    r.frame(100000);
    r.back();
    r.frame(200000);
    assert.equal(r.game.distance,distance);
    return {distance, x, lives, fish, smashes};
  };
  assert.deepEqual(simulate(30),simulate(60));
  assert.deepEqual(simulate(60),simulate(120));
});

test('record writes only once at the finish, failed saves retain the session best on retry', () => {
  let writes = 0;
  const storage = { read: () => 'bad', write() { writes++; throw Error('no storage'); } };
  const r = playRush({ seed: 113, sound, storage });
  assert.equal(r.best,0);
  r.steer(0);
  for(let i=0; i<1500; i++) r.frame(50*i);
  assert.ok(r.game.done && !r.saved);
  assert.equal(writes,1);
  const old = r.game;
  assert.equal(r.best,Math.floor(old.distance));
  r.again();
  assert.ok(r.game.started && !r.game.done);
  assert.equal(r.game.lives,3);
  assert.notEqual(r.game.seed,old.seed);
  assert.equal(r.previous,r.best);
});

test('road boundaries stay aligned with player and obstacles across viewport sizes', () => {
  for(const side of [0, 15, 400]) for(const x of [-.74, 0, .74]) {
    const layout = rushLayout({side,top:50,bottom:760},{x,distance:500});
    const player = layout.project(x,0);
    assert.equal(player.y,layout.ground);
    assert.ok(player.x>=58-side && player.x<=302+side);
    const far = layout.project(x,20);
    assert.ok(far.y < player.y && far.y > layout.horizon);
    assert.ok(far.z > 0 && far.z < player.z);
  }
});
