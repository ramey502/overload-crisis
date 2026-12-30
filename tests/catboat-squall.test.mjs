import assert from 'node:assert/strict';
import test from 'node:test';
import { steer, voyage } from '../labs/catboat/boat.mjs';
import { dailyLog } from '../labs/catboat/daily.mjs';
import { draw, layout } from '../labs/catboat/view.mjs';

const cue = '浪来了！';

// Record visible labels with their opacity, including the renderer's save
// and restore operations. No clock, navigation or weather APIs are mocked.
function render(g, options = {}) {
  const labels = new Map(), alpha = [];
  const noop = () => {}, gradient = () => ({ addColorStop: noop });
  const c = new Proxy({
    globalAlpha: 1,
    save() { alpha.push(this.globalAlpha); },
    restore() { this.globalAlpha = alpha.pop(); },
    createLinearGradient: gradient, createRadialGradient: gradient,
    measureText: value => ({ width: value.length * 10 }),
    fillText(value) { labels.set(value, this.globalAlpha); },
  }, { get: (target, key) => target[key] ?? noop });
  const art = { canvas: () => ({ getContext: () => c }) };
  const run = { g, log: dailyLog({}, 42), rainbowAt: null, ...options };
  draw(c, art, run, layout(580, 47, 34));
  return labels;
}

function sailing(seed) {
  const g = voyage(seed, 2, true, false, true, true);
  steer(g, 0);
  g.time = g.sea.wind.start - .5;
  g.next = g.time + 3;
  return g;
}

test('only squalls get a brief, read-only cue synchronized with the wind and sailing clock', () => {
  const mild = sailing(1);
  assert.equal(mild.sea.wind.squall, false);
  assert.ok(!render(mild).has(cue));
  for (const seed of [0, 2]) {
    const g = sailing(seed);
    const { start, squall } = g.sea.wind;
    assert.ok(squall);
    for (const [offset, opacity] of [[-1.1,0],[-1.01,.5],[-.6,1],[0,1],[.15,.5],[.3,0]]) {
      g.time = start + offset;
      g.clock = 100;
      const before = structuredClone(g);
      const labels = render(g);
      if (opacity) assert.ok(Math.abs(labels.get(cue) - opacity) < 1e-6);
      else assert.ok(!labels.has(cue));
      assert.deepEqual(g, before);
    }
  }
});

test('a guest keeps the forecast visible, while tutorials, awards, rescues and the gold-flag meter take priority', () => {
  const g = sailing(0);
  assert.ok(render(g).has(cue));
  const sweep = { start:g.time + 1, side:1, progress:.5, resolved:false };
  const metering = render({ ...g, sweep });
  assert.ok(metering.has('稳住！') && !metering.has(cue));
  assert.ok(!render({ ...g, sweep:{ ...sweep, progress:1 } }).has(cue));
  assert.ok(!render({ ...g, harborSize:g.count }).has(cue));
  assert.ok(!render({ ...g, clears:1, clearAt:g.time - .5 }).has(cue));
  assert.ok(!render(g, { paused:true }).has(cue));
  assert.ok(!render(g, { rescue:{ target:g.time + 1 } }).has(cue));
  const guest = { ...g, count:9, guest:1, cats:g.cats.map((cat, i) =>
    i ? cat : { ...cat, side:-1, guest:1, landed:g.time - .6 }) };
  assert.equal(render(guest).get(cue), 1);
  guest.cats[0].landed -= 1;
  assert.ok(render(guest).has(cue));
});

test('the offshore pennant stays readable before or after the first squall and never covers the forecast', () => {
  const banner = '第二关·闯外海';
  for (const lead of [.1, .55, 1, 1.6]) {
    const g = sailing(0);
    g.short = false;
    g.harborSize = 4;
    g.count = 5;
    g.homeAt = g.sea.wind.start - 1.1 - lead - 1.55;
    g.delivered = 4;
    let visible = 0, notices = 0, shown = false;
    for (let i = 0; i < 90; i++) {
      g.time = g.homeAt + 1.55 + i * .05;
      const labels = render(g);
      const next = labels.get(banner) > .05;
      assert.ok(!next || !labels.has(cue));
      if (next && !shown) notices++;
      if (labels.get(banner) > .9) visible++;
      shown = next;
    }
    assert.equal(notices, 1);
    assert.ok(visible >= 10);
  }
});
