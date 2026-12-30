import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, dressCrew, steer, voyage } from '../labs/catboat/boat.mjs';
import { dailyLog, dailyRoute, dayNumber, guestFor, readInvite, scoreFor, shareInfo } from '../labs/catboat/daily.mjs';
import { startFamily, tryTurnBack } from '../labs/catboat/family.mjs';
import { capture, createRecorder, restoreRescue, findRescue } from '../labs/catboat/rescue.mjs';

const day = dayNumber(Date.parse('2026-12-31T12:00:00+08:00'));
const route = dailyRoute(day);

function create(pilot, short = true) {
  const g = voyage(route.seed, route.condition, short, false, true, true);
  dressCrew(g, guestFor(day), 0);
  startFamily(g, pilot);
  return g;
}

test('a missed guest persists across a restart, while only a real delivery recruits a pilot', () => {
  const pending = dailyLog({ day, island:18, mask:127, waitingGuest:0 },day+1);
  assert.equal(pending.pilot,undefined);
  assert.equal(pending.waitingGuest,0);
  const saved = { day, island:18, mask:127, reunited:0 };
  const same = dailyLog(saved,day);
  assert.equal(same.reunited,0);
  assert.equal(same.pilot,undefined);
  const tomorrow = dailyLog(same,day+1);
  assert.equal(tomorrow.pilot,0);
  assert.equal(tomorrow.reunited,undefined);
  assert.equal(dailyLog(tomorrow,day+1).pilot,0);
  assert.equal(dailyLog(tomorrow,day+2).pilot,undefined);
  // An old collection, invalid saved value, or a future timestamp cannot grant help.
  for (const bad of [{mask:127},{reunited:-1},{reunited:7},{reunited:'2'},{reunited:2,day:day+2}])
    assert.equal(dailyLog({ day, ...bad },day+1).pilot,undefined);
});

test('the same late correction earns a fourth real passenger only when a returning pilot turns', () => {
  const ordinary = create(), helped = create(2);
  let a,b,held=0,aim=0;
  for (let i=0; i<320; i++) {
    if (i%3===0) aim=Math.round(12*Math.max(-1,Math.min(1,-3.5*helped.angle-.56*helped.omega)))/12;
    const x=b?.jumps.length && held++<10 ? 1 : aim;
    for(const g of [ordinary,helped]) {
      steer(g,x);
      advance(g,.05);
      assert.ok(!g.lost);
    }
    a ||= ordinary.transfer;
    b ||= helped.transfer;
    if (!helped.turnUsed) {
      assert.equal(helped.angle,ordinary.angle);
      assert.equal(helped.omega,ordinary.omega);
      assert.equal(helped.delivered,ordinary.delivered);
    }
    assert.equal(ordinary.next,helped.next);
    assert.equal(ordinary.count,helped.count);
  }
  assert.ok(b.turnAt && b.until-b.turnAt <= .801);
  assert.equal(a.landed,3);
  assert.ok(ordinary.cats.includes(ordinary.kitten));
  assert.equal(b.landed,4);
  assert.equal(b.cats.at(-1),helped.kitten);
  assert.ok(!helped.cats.includes(helped.kitten));
  assert.equal(helped.events.filter(e=>e.type==='turn').length,1);
  assert.equal(ordinary.events.filter(e=>e.reunited!=null).length,0);
  assert.deepEqual(helped.events.filter(e=>e.reunited!=null).map(e=>e.reunited),[guestFor(day)]);
  // Even an empty stretch cannot grant two turnarounds in one voyage.
  const spare={pilot:helped.pilot, start:helped.time, riders:[{},{}],cats:[{}]};
  tryTurnBack(helped,spare,3);
  assert.equal(spare.turnAt,undefined);
});

test('no steering credit is given just because a pilot returned, and a gold boat cannot be delayed', () => {
  const g=create(0);
  g.next=4;
  const trip={pilot:g.pilot, start:0, riders:[{},{}],cats:[{}],until:3.26,exit:4.14};
  g.sweep={start:3.1};
  tryTurnBack(g,trip,3.27);
  assert.equal(trip.turnAt,undefined);
  g.sweep=null;
  g.nextPickup=g.count+1;
  tryTurnBack(g,trip,3.27);
  assert.equal(trip.turnAt,undefined);
  g.next=8;
  tryTurnBack(g,trip,3.27);
  assert.equal(trip.turnAt,3.27);
  assert.equal(g.delivered,0);
  assert.equal(trip.cats.length,1);
  assert.equal(g.next,8);
});

test('v7 handoffs preserve the real passenger, including pilot zero and an already spent assist', () => {
  for (const used of [true,false]) {
    const g=create(0);
    if (used) g.turnUsed=true;
    while(g.time<4) {
      steer(g,-3.5*g.angle-.56*g.omega);
      advance(g,.1);
    }
    g.angle=.21;
    g.omega=0;
    const rec=createRecorder();
    capture(rec,g);
    const score=scoreFor(g,route.seed);
    score.tenths+=21;
    score.rescue=findRescue(rec,score);
    assert.ok(score.rescue);
    const q=Object.fromEntries(new URLSearchParams(shareInfo(score).query));
    assert.deepEqual([q.cb,q.p],['7','0']);
    const r=restoreRescue(q.r,readInvite(q));
    assert.equal(r.kitten,r.cats[3]);
    assert.equal(r.kitten.guest,g.guest);
    assert.equal(r.pilot.guest,0);
    assert.equal(!!r.turnUsed,used);
    assert.equal(restoreRescue(q.r,readInvite({...q,p:'1'})),null);
    assert.equal(restoreRescue(q.r,readInvite({...q,cb:'6'})),null);
  }
});
