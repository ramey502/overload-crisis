import { readFile } from 'node:fs/promises';
import { scoopPlugin as previous } from '../catboat-catch/adapter.mjs';

// Apply only to this lab's in-memory module graph.
function hook(s, anchor, replacement) {
  if (!s.includes(anchor) || s.indexOf(anchor)!==s.lastIndexOf(anchor))
    throw Error('检查甩船接口 '+anchor);
  return s.replace(anchor,()=>replacement);
}

function physics(s) {
  s=hook(s,"import {boardingDue, samplePull}", "import {boardingDue, dock, offshore, stroke, volley} from '../catboat-fling/fling.mjs';\nimport {samplePull}");
  s=hook(s,'g.started = g.drag = true;', 'const newTouch = !g.drag; g.started = g.drag = true;');
  s=hook(s,'if (g.scoop) samplePull(g);','if (g.scoop) samplePull(g); stroke(g,newTouch);');
  s=hook(s,'else callTender(g, -cat.side);','else if (offshore(g)) dock(g, -cat.side); else callTender(g, -cat.side);');
  s=hook(s,'if (trip.jumps) return chainFerry', 'if (trip.fling) return volley(g,trip,launchPose,deliver);\n  if (trip.jumps) return chainFerry');
  s=hook(s,'function departureTime(trip) {','function departureTime(trip) {\n  if (trip.fling) return trip.departure;');
  s=hook(s,'function exitTime(trip) {','function exitTime(trip) {\n  if (trip.fling) return trip.departure+.86;');
  // Just as after the harbor, the first three on an empty boat must be
  // awake so the player can balance them with the light.
  s=hook(s,'cat.wake = arriving ?', 'cat.wake = (arriving || (g.hauls && g.count-g.unloadedAt<3)) ?');
  return s;
}

function visuals(s) {
  s="import {promptFling,wake} from '../catboat-fling/art.mjs';\n"+s;
  s=hook(s,'if (!scoopHint(c, g,', 'if (!promptFling(c,g,pad,tilt,label,chevrons) && !scoopHint(c, g,');
  s=hook(s,'drawTransfers(c, art, v, g, angle, y);','wake(c,v,g,angle); drawTransfers(c, art, v, g, angle, y);');
  s=hook(s,'const crouch = ready ?',`const squat = trip?.fling && trip.launched && trip.riders.includes(cat)
      ? 1.06*sin(PI*unit((g.time-trip.fired)/trip.span)) : 0;
    const crouch = squat || (ready ?`);
  s=hook(s,'unit(trip.charge / .13) * .8 : 0;', 'unit(trip.charge / .13) * .8 : 0);');
  s=hook(s,'if (!trip?.jumps || trip.arrived', 'if (trip?.fling || !trip?.jumps || trip.arrived');
  return s;
}

function tender(s) {
  s="import {beacon,berth,airborne} from '../catboat-fling/art.mjs';\n"+s;
  // Before the flick the departure time is open. Avoid Infinity/Infinity.
  s=hook(s,'const leave = ease(', 'const leave = trip.fling && !trip.launched ? 0 : ease(');
  s=hook(s,'if (trip.turnAt != null',`if (trip.fling) {
    p.fling=trip;
    const near=(1-enter)*(1-leave);
    p.size *= 1+.29*near;
    p.x -= side*20*near*zoom;
    p.y += 15*near*zoom;
    const hit=trip.jumps[trip.riders.length-1];
    if(hit) {
      const k=unit((t-hit.landing)/.34);
      const dunk=sin(2*PI*k)*(1-k);
      p.y+=13*dunk*zoom;
      p.tilt-=side*.14*dunk;
    }
  }
  if (trip.turnAt != null`);
  s=hook(s,'return familySeat(p);','return familySeat(p);\n  if (p.fling) return berth(p,i);');
  s=hook(s,'skiff(c, art, g.clock, p, helper);','skiff(c, art, g.clock, p, helper); beacon(c,p);');
  s=hook(s,'c.translate(mix(x0, pos.x, f)',`if (p.fling) airborne(c,p,i,u,x0,y0,pos,v.scale*room,size,tilt);
    else {
    c.translate(mix(x0, pos.x, f)`);
  s=hook(s,'c.scale(size, size);\n    drawCat(c, art, { ...cat, time: g.clock, look: p.side, jump', 'c.scale(size, size);\n    }\n    drawCat(c, art, { ...cat, time: g.clock, look: p.side, jump');
  return s;
}

function audio(s) {
  s=hook(s,'ringDip: .21,','ringDip: .21, sling: .32, spring: .50, plop: .15, dunk: .39,');
  s=hook(s,"case 'ringDip':",`case 'sling':
      wood(0,191,.98); ring(.012,110,.074,.18,1170);
      spray(.014,.30,.31,.52); break;
    case 'spring':
      ring(0,165,.058,.15,-470); spray(.01,.48,.39,.44);
      bubbles(.061,.77); break;
    case 'plop':
      ring(0,396,.032,.23,1810); wood(.009,388,.37); break;
    case 'dunk':
      wood(0,161,.94); spray(.012,.37,.27,.48); bubbles(.08,1.18); break;
    case 'ringDip':`);
  return hook(s,"if (kind === 'jump')", "if (kind === 'plop') return emit('plop',.81+.055*strength,.85);\n      if (kind === 'jump')");
}

function controller(s) {
  s=hook(s,'advance(run.g, ms / 1000,', 'if(run.g.transfer?.fling) run.g.byTilt=!!run.tilt?.enabled;\n        advance(run.g, ms / 1000,');
  return hook(s,"if (e.type === 'ring')",`if (e.type === 'fling') { sound.play('sling'); env.vibrate(false); }
    if (e.type === 'spring') sound.play('spring');
    if (e.type === 'pop') sound.play(e.last?'dunk':'plop',e.index);
    if (e.type === 'ring')`);
}

export const scoopPlugin = {
  name:'catboat-fling',
  setup(build) {
    previous.setup({
      onLoad(options,load) {
        build.onLoad(options,async args=>{
          const input=await load(args);
          if(!input)return;
          const apply={boat:physics, view:visuals, sound:audio, play:controller}[args.path.split('/').pop().split('.')[0]];
          const s=input.contents.replaceAll("'catboat-catch-","'catboat-fling-");
          return {...input,contents:apply?apply(s):s};
        });
      },
    });
    build.onLoad({filter:/catboat\/tender\.mjs$/}, async ({path})=>
      ({contents:tender(await readFile(path,'utf8')),loader:'js'}));
  },
};
