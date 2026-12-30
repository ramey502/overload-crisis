import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, steer, voyage } from '../labs/catboat/boat.mjs';
import { drawCat } from '../labs/catboat/cats.mjs';
import { drawAccessory } from '../labs/catboat/guests.mjs';
import { drawIsland, drawShore } from '../labs/catboat/island.mjs';
import { drawTender } from '../labs/catboat/tender.mjs';

const view = { water: 361, horizon: 220, scale: .86 };

// Sample one sprite per cat and the captain's hat from the real renderer.
// The tests don't depend on atlas dimensions or the number of moving paws.
function observer() {
  const noop = () => {};
  const calls = [];
  const c = new Proxy({
    globalAlpha: 1,
    createLinearGradient: () => ({ addColorStop: noop }),
    drawImage: (image, x, y) => calls.push({ image, x, y }),
  }, { get: (target, key) => target[key] ?? noop });
  const art = { canvas: () => ({ getContext: () => c }) };
  function sample(render) {
    calls.length = 0;
    render();
    return calls[0];
  }
  const coats = [0,1,2,3,4].map(coat => sample(() => drawCat(c, art, { coat })));
  const hat = sample(() => drawAccessory(c, 6, 0, art));
  return render => {
    calls.length = 0;
    render(c, art);
    const matches = a => b => a.image === b.image && a.x === b.x && a.y === b.y;
    return {
      cats: calls.map(call => coats.findIndex(matches(call))).filter(i => i !== -1),
      hats: calls.filter(matches(hat)).length,
    };
  };
}

test('the beach shows a small family as the island grows, with the pilot away at sea', () => {
  const read = observer();
  for (const [total, expected] of [[0,0], [1,1], [2,2], [4,2], [10,3], [50,4], [1000,4], [1e6,4]]) {
    const { cats } = read((c, art) => drawIsland(c, art, view, total, .4));
    assert.equal(cats.length, expected);
    if (total >= 2) assert.ok(cats.includes(0) && cats.includes(4));
    const away = read((c, art) => drawShore(c, art, total, .5, 1, true));
    assert.equal(away.cats.length, expected);
    assert.ok(!away.cats.includes(4));
  }
});

test('close-up routines respect the saved residents and leave the pilot at sea when away', () => {
  const read = observer();
  for (const routine of [0,1,2]) {
    const scene = Object.freeze({ hammock:true, lamp:true, driftwood:true, flag:true,
      fresh:15, routine, night:routine===2 });
    for (const [total,expected] of [[0,0],[1,1],[4,2],[10,3],[50,4],[1000,4]]) {
      const paint = (c,art,t,away,orange) => drawShore(c,art,total,t,0,away,Infinity,orange,scene);
      const regular = read((c,art) => paint(c,art,.7,false,true));
      const away = read((c,art) => paint(c,art,1.9,true,false));
      assert.equal(regular.cats.length,expected);
      assert.equal(away.cats.length,expected);
      assert.equal(regular.cats.includes(0),total>=2);
      assert.equal(regular.cats.includes(4),total>0);
      assert.equal(away.cats.includes(0),false);
      assert.equal(away.cats.includes(4),false);
    }
  }
});

test('the first crossing carries the white cat as a passenger, later trips give it a separate helm', () => {
  const read = observer();
  const g = voyage(17, 0, false, false, true);
  const seen = new Set();
  while (!g.lost && g.time < 70 && seen.size < 3) {
    steer(g, -3.5*g.angle - .56*g.omega);
    advance(g, .05);
    g.events.length = 0;
    const trip = g.transfer;
    if (!trip?.arrived) continue;
    const key = trip.sweep ? 'gold' : trip.finale ? 'first' : 'regular';
    if (seen.has(key)) continue;
    seen.add(key);
    const before = structuredClone(g);
    const plain = read((c, art) => drawTender(c, art, view, g));
    const withPilot = read((c, art) => drawTender(c, art, view, g, true));
    assert.deepEqual(g, before);
    assert.equal(plain.cats.length, trip.cats.length);
    if (key === 'first') {
      assert.ok(plain.cats.includes(4));
      assert.deepEqual(withPilot, plain);
    } else {
      assert.deepEqual(withPilot.cats, [4, ...plain.cats]);
      assert.equal(withPilot.hats, plain.hats + 1);
    }
  }
  assert.deepEqual([...seen], ['first', 'regular', 'gold']);
});

test('an interrupted crossing leaves the orange passenger off the beach until rescued', () => {
  const read = observer();
  const partial = read((c, art) => drawIsland(c, art, view, 3, .4, 0, false, false));
  assert.deepEqual(partial.cats, [4,1]);
  const next = read((c, art) => drawShore(c, art, 7, .4, 0, false, undefined, true));
  assert.deepEqual(next.cats, [4,0]);
});

test('the first four disembark in one motion without duplicating the white or orange cat', () => {
  const read = observer();
  const g = voyage(17, 0, false, false, true);
  const stages = new Set();
  while (!g.lost && g.time < 10) {
    steer(g, -3.5*g.angle - .56*g.omega);
    advance(g, .05);
    g.events.length = 0;
    if (g.homeAt == null || !g.transfer) continue;
    const age = g.time - g.homeAt;
    const shore = read((c, art) => drawShore(c, art, g.delivered, g.clock, 1, false, age));
    const boat = read((c, art) => drawTender(c, art, view, g, true, g.delivered));
    stages.add(shore.cats.length);
    for (const coat of [4,0]) {
      assert.equal([...shore.cats, ...boat.cats].filter(n => n === coat).length, 1);
    }
    if (age > 1) {
      assert.deepEqual(shore.cats, [4,0]);
      assert.deepEqual(boat.cats, []);
      // No home island is shown when taking over a friend's boat.
      const rescue = read((c, art) => drawTender(c, art, view, g));
      assert.equal(rescue.cats.length, 4);
      assert.equal(g.delivered, 4);
    }
    assert.equal(boat.hats, 0);
  }
  assert.deepEqual([...stages], [0,1,2]);
});
