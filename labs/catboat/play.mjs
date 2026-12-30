import { createSound } from './sound.mjs';
import { voyage, dressCrew, steer, release, advance, clamp } from './boat.mjs';
import { layout, draw, resultActions, settingsHit } from './view.mjs';
import { createTilt } from './tilt.mjs';
import { advanceHat, droppedHat } from './hat.mjs';
import { homeScene, rememberDelivery } from './harbour.mjs';
import { startFamily } from './family.mjs';
import { encodeIsland, snapshotIsland } from './isle-link.mjs';
import { createRecorder, capture, findRescueClip, restoreRescue } from './rescue.mjs';
import {
  canPrepareStars, dailyLog, dailyRoute, dayNumber, fleetGoal, guestFor, hasRainbow, rememberBest, scoreFor,
} from './daily.mjs';

const bestKey = 'catboat-record-v1';
export const soundKey = 'catboat-audio-v1';

function sameInvite(a, b) {
  return a && a.seed === b.seed && a.count === b.count && a.tenths === b.tenths &&
    a.condition === b.condition && a.compact === b.compact && a.mixed === b.mixed &&
    a.chain === b.chain && a.family === b.family && a.pilot === b.pilot &&
    a.short === b.short && a.rescue === b.rescue &&
    a.extra === b.extra && a.delivered === b.delivered && a.hauled === b.hauled &&
    encodeIsland(a.isle) === encodeIsland(b.isle);
}

export function play(env, images, schedule) {
  let preferences;
  try { preferences = env.readSound?.(); } catch {}
  const sound = createSound(env.audio, env.loadMusic, preferences || {});
  const run = {
    best: env.readBest(bestKey), sound, settingsOpen: false, paused: false, reward: env.reward,
    shareLabel: env.shareLabel, rescueLabel: env.rescueLabel, replyLabel: env.replyLabel,
    log: dailyLog(env.readLog(), dayNumber()),
  };
  const screen = env.screen, c = screen.getContext('2d');
  const art = { ...images, canvas: env.createCanvas };
  // A finger can stay down after it has stopped steering (pause or spill).
  // Keep tracking it until lift so no other contact inherits the gesture.
  const contacts = new Set();
  let last, hidden = false, pointer = null, v, zoom, left, top, tap, prepareCard;
  let dirty = false, resumeAfterSettings = false;
  let recorder, lastInvite, queuedBoat, preparedNight;
  // Keep one story for the title and image, including repeated menu opens.
  let copyIndex = run.log.rounds;
  run.tilt = createTilt(env.tilt, () => {
    run.tiltPending = false;
    run.tiltNotice = 2600;
    // Never leave a player balancing against an old sensor reading. Let
    // them re-grip the phone and resume by sliding from the same frame.
    if (run.g.started && !run.g.lost && !run.waiting && !run.paused) pause(true);
    last = undefined;
  });

  function reset(rival, shared = rival?.rescue && restoreRescue(rival.rescue, rival)) {
    // Visiting is a camera choice. A menu invitation still plays our own
    // route, with our own tutorial, controls, personal bests and rewards.
    run.visiting = rival?.isle;
    if (rival?.visit) rival = null;
    run.settingsOpen = resumeAfterSettings = false;
    run.tiltPending = false;
    run.tiltNotice = 0;
    const day = dayNumber();
    run.retry = !!run.g?.lost && !rival && !run.visiting && day === run.log.day;
    if (day !== run.log.day) run.log = dailyLog(run.log, day);
    run.waiting = !!shared;
    run.rescue = shared ? { from: shared.time, target: rival.tenths / 10 } : null;
    run.rival = rival;
    run.nextRival = null;
    queuedBoat = null;
    const route = rival || (!run.log.sailedToday && dailyRoute(day));
    run.g = shared || voyage(route?.seed, route?.condition, rival ? !!rival.short : run.log.learned,
      false, !rival || !!rival.compact, !rival || !!rival.mixed, !rival || !!rival.chain,
      !rival || !!rival.family);
    // Only the player's own first crossing teaches the gold-flag pickup.
    // A challenge or handoff keeps its original clock and instructions.
    if (!rival && !run.g.short) run.g.teachBalance = true;
    run.hat = !rival && run.log.hat ? { target: run.log.hat, caughtAt: null } : null;
    run.seed = rival?.seed ?? run.g.seed;
    if (!shared) {
      const waiting = !rival && run.g.family ? run.log.waitingGuest : undefined;
      dressCrew(run.g, waiting ?? guestFor(day), run.log.mask);
      startFamily(run.g, rival ? rival.pilot : run.log.pilot);
    }
    recorder = run.rescueLabel || env.prepareShare ? createRecorder() : null;
    run.departedWith = run.log.island;
    run.sailedWith = run.log.keepsakes;
    run.shore = homeScene(run.log);
    preparedNight = undefined;
    run.deliveryTarget = run.log.bestDelivered;
    run.delivery = null;
    run.reunionAt = null;
    run.firstReunion = false;
    run.rainbowAt = hasRainbow(run.log) ? -Infinity : null;
    run.result = run.notice = null;
    run.record = run.newGuest = run.offer = prepareCard = false;
  }
  function begin() {
    if (dayNumber() !== run.log.day) reset(run.rival);
    run.tiltNotice = 0;
    if (!run.rival && !run.log.sailedToday) {
      run.log.sailedToday = true;
      dirty = true;
    }
    if (!run.rival && run.g.kitten && run.log.reunited !== run.g.guest) {
      run.log.waitingGuest = run.g.guest;
      dirty = true;
    }
    if (run.waiting) {
      run.waiting = false;
      if (recorder) capture(recorder, run.g);
    }
    env.metrics?.started(!!run.rescue, !!run.rival, !!run.rival?.extra);
    sound.play('start');
  }
  function invite(rival) {
    // WeChat may repeat the launch query on foregrounding, even after a retry.
    if (!rival || sameInvite(lastInvite, rival) || sameInvite(run.rival, rival)) return;
    lastInvite = rival;
    if (rival.visit) {
      // Never replace an active voyage or a pending rescue with a postcard.
      if (!run.g || (!run.waiting && !run.nextRival && (!run.g.started || run.g.lost))) {
        pointer = tap = null;
        reset(rival);
      }
      return;
    }
    const shared = rival.rescue && restoreRescue(rival.rescue, rival);
    if (rival.rescue && !shared) rival = { ...rival, rescue: undefined };
    env.metrics?.opened(!!shared, !!rival.extra);
    if (run.g?.started && !run.waiting && !(run.g.lost && shared)) {
      run.nextRival = rival;
      queuedBoat = shared;
    } else {
      pointer = tap = null;
      reset(rival, shared);
    }
  }
  function saveLog() {
    run.storageFailed = !env.saveLog(run.log);
    dirty = run.storageFailed;
  }
  function action(key) {
    const result = run.result;
    if (!result) return;
    const notify = text => {
      if (run.result === result) run.notice = text;
    };
    if (key === 'share') {
      env.share(result, art, notify);
    } else if (key === 'reward' && run.offer && run.log.day === dayNumber()) {
      run.log.tried = true;
      saveLog();
      run.reward.show(complete => {
        if (!complete || run.result !== result || run.log.day !== dayNumber()) return;
        run.log.stars = true;
        saveLog();
        notify('已解锁星光浪花，今天有效');
      });
    }
  }

  function resize() {
    const i = env.windowInfo();
    const {windowWidth: w, windowHeight: h} = i;
    const dpr = clamp(i.pixelRatio || 1, 1, 2);
    screen.width = Math.round(w * dpr);
    screen.height = Math.round(h * dpr);
    zoom = Math.min(w / 390, h / 580);
    const vh = Math.min(960, h / zoom);
    top = (h - vh * zoom) / 2;
    left = (w - 390 * zoom) / 2;
    const inset = Math.max(0, (i.safeArea?.top || 0) - top);
    v = layout(vh, inset / zoom + 6, Math.max(0, h - (i.safeArea?.bottom || h) - top) / zoom);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#103a5c';
    c.fillRect(0,0,screen.width,screen.height);
    c.setTransform(zoom*dpr,0,0,zoom*dpr,left*dpr,top*dpr);
  }
  function up(id, x, y) {
    contacts.delete(id);
    if (pointer === null || pointer !== id) return;
    // A quick flick can arrive as start + end without a move in between.
    // Cancels and background transitions deliberately omit the end point.
    if (Number.isFinite(x) && Number.isFinite(y)) {
      move(id, x, y);
      if (tap) {
        const key = tap.key;
        pointer = tap = null;
        if (key !== 'preview') action(key);
        return;
      }
    }
    pointer = tap = null;
    if (!run.waiting && !run.tilt?.enabled) release(run.g);
  }
  function pause(flag) {
    pointer = tap = null;
    run.paused = flag;
    if (flag) {
      if (run.g.drag && !run.waiting) release(run.g);
      run.tilt?.stop();
      run.tiltPending = false;
      sound.pause();
    } else {
      run.tiltNotice = 0;
      sound.resume();
    }
    last = undefined;
  }
  function beginTilt() {
    run.tiltPending = false;
    if (run.paused) pause(false);
    if (!run.g.started || run.waiting) begin();
    steer(run.g, run.tilt.aim);
  }
  function requestTilt() {
    // Start the voyage clock only once the sensor is actually usable.
    run.tiltPending = true;
    if (run.paused) last = undefined;
    run.tilt.start();
    if (run.tilt.ready) beginTilt();
  }
  function selectTilt(enabled) {
    run.tiltPending = false;
    run.tiltNotice = 0;
    run.tilt.select(enabled);
    // The title doubles as a live preview without spending the first voyage.
    if (enabled && !run.paused && !run.g.lost) run.tilt.start();
    sound.play('select');
    if (run.paused) last = undefined;
  }
  function openSettings() {
    if (run.tiltPending) {
      run.tiltPending = false;
      run.tilt.stop();
    }
    resumeAfterSettings = run.g.started && !run.g.lost && !run.waiting && !run.paused;
    if (resumeAfterSettings) pause(true);
    run.settingsOpen = true;
    last = undefined;
  }
  function changeSetting(key) {
    last = undefined; // Redraw the panel even if the voyage clock is paused.
    if (key === 'close') {
      run.settingsOpen = false;
      if (resumeAfterSettings) {
        resumeAfterSettings = false;
        if (run.tilt?.enabled) requestTilt();
        else pause(false);
      }
    } else if (key === 'slide' || key === 'tilt') {
      selectTilt(key === 'tilt');
    } else if (key === 'music' || key === 'effects') {
      if (key === 'music') sound.setMusic(!sound.musicEnabled);
      else if (sound.setEffects(!sound.effectsEnabled)) sound.play('select');
      try {
        env.saveSound?.({ music: sound.musicEnabled, effects: sound.effectsEnabled });
      } catch {} // Storage failure only affects the next launch.
    }
  }
  function down(id, x, y, primary = true) {
    if (hidden || contacts.has(id)) return;
    contacts.add(id);
    const px = (x - left) / zoom, py = (y - top) / zoom;
    if (px < 0 || px > 390 || py < 0 || py > v.h) return;
    const atTop = Math.abs(py - v.top) < 23;
    const settings = atTop && Math.abs(px - 32) < 23;
    const pauseButton = atTop && Math.abs(px - 79) < 23 && run.g.started && !run.g.lost && !run.waiting;
    if (!primary || contacts.size > 1) {
      // Only a second finger alongside an active slide can use the two
      // sailing controls. It may never dismiss a panel or resume a pause.
      if (contacts.size !== 2 || pointer === null || tap || !run.g.drag || run.tilt?.enabled ||
          run.paused || run.settingsOpen || (!settings && !pauseButton)) return;
    }
    sound.unlock();
    // The entire gesture belongs to the open panel, including a tap outside it.
    if (run.settingsOpen) {
      changeSetting(settingsHit(v, !!run.tilt, px, py));
      return;
    }
    if (settings) {
      openSettings();
      return;
    }
    if (pauseButton) {
      if (run.paused && run.tilt?.enabled) requestTilt();
      else pause(!run.paused);
      return;
    }
    if (run.paused && !run.tilt?.enabled) pause(false);
    if (run.g.lost) {
      const button = resultActions(run, v).find(b => Math.abs(b.x-px) < b.w/2 && Math.abs(b.y-py) < 21);
      if (button) {
        pointer = id;
        tap = {key: button.key, px, py};
        return;
      }
      reset(run.nextRival, queuedBoat);
      if (run.waiting) {
        // A tap reveals the queued rescue before its clock starts. A player
        // who keeps swiping can take control in the very same gesture.
        pointer = id;
        tap = {key: 'preview', px, py};
        return;
      }
    }
    if (run.tilt?.enabled) {
      if (!run.g.started || run.waiting || run.paused) requestTilt();
      return;
    }
    if (!run.g.started || run.waiting) begin();
    pointer = id;
    steer(run.g, (px - 195) / 140);
  }
  function move(id, x, y) {
    if (id !== pointer || run.paused) return;
    const px = (x - left) / zoom;
    if (tap) {
      if (Math.hypot(px - tap.px, (y - top) / zoom - tap.py) < 12) return;
      const preview = tap.key === 'preview';
      tap = null;
      if (!preview) reset(run.nextRival, queuedBoat);
      if (run.tilt?.enabled) {
        pointer = null;
        requestTilt();
        return;
      }
      begin();
    }
    if (!run.tilt?.enabled) steer(run.g, (px - 195) / 140);
  }
  function onEvent(e) {
    const g = run.g;
    if (e.type === 'deliver' && !run.rescue) {
      run.log.island = Math.min(Number.MAX_SAFE_INTEGER, run.log.island + e.count);
      const sent = e.total ?? g.delivered;
      run.log.bestDelivered = Math.max(run.log.bestDelivered, sent);
      const milestone = sent >= fleetGoal && sent - e.count < fleetGoal;
      const firstOffshoreToday = e.home && !run.log.harborCleared;
      if (e.reunited != null) {
        run.reunionAt = e.at;
        const bit = 1 << e.reunited;
        run.newGuest = !(run.log.mask & bit);
        run.log.mask |= bit;
        if (!run.rival) {
          run.firstReunion = run.log.reunited !== e.reunited;
          run.log.reunited = e.reunited;
          delete run.log.waitingGuest;
        }
      }
      if (e.home) {
        run.log.harborCleared = true;
        if (g.compact) run.log.learned = true;
      }
      if (e.clear) {
        run.log.bestClears = Math.max(run.log.bestClears, g.clears);
        run.rainbowAt = g.clock;
        sound.play('celebrate');
        env.vibrate(false);
      } else if ((milestone || e.home || e.reunited != null) && !g.lost) sound.play('arrive');
      rememberDelivery(run.log, e);
      run.shore = homeScene(run.log, run.sailedWith);
      // A later kitten in this burst must not immediately hide the celebration.
      if (milestone || !run.delivery?.milestone || g.time - run.delivery.at >= 1.7)
        run.delivery = { at: e.at, count: e.count, milestone, home: e.home, firstOffshoreToday, clear: e.clear };
      dirty = true;
    }
    if (e.type === 'board' && !run.rescue) {
      // Count only real arrivals. Do not write storage or pause the next jump.
      if (rememberBest(run.log, g.count, run.seed)) dirty = true;
      if (run.rainbowAt === null && hasRainbow(run.log)) run.rainbowAt = g.clock;
      if (g.family && !run.rival && e.cat === g.kitten && run.log.reunited !== g.guest) {
        run.log.waitingGuest = g.guest;
        dirty = true;
      }
      if (!g.family && e.cat.guest != null) {
        const bit = 1 << e.cat.guest;
        run.newGuest = !(run.log.mask & bit);
        run.log.mask |= bit;
        if (run.newGuest) dirty = true;
      }
    }
    if (e.type === 'board') {
      sound.play('land', 1, e.cat.fat);
      if (e.cat.fat) env.vibrate(false);
    }
    if (e.type === 'jump') sound.play('jump', e.count);
    if (e.type === 'turn') sound.play('stable');
    if (e.type === 'save') sound.play('stable');
    if (e.type === 'warn') sound.play('wobble');
    if (e.type === 'end') {
      pointer = null;
      run.tilt?.stop();
      run.result = scoreFor(g, run.seed);
      // Keep the unrounded crossing time local for the ribbon and postcard.
      // A result just shy of a cape can round up to the next tenth.
      run.result.sailed = g.time;
      if (run.rainbowAt !== null) run.result.rainbow = true;
      // A rescue starts with somebody else's passengers and clock. Keep it
      // out of personal records, island population, guest unlocks and ads.
      if (run.rescue) {
        run.result.extra = Math.max(0, run.result.tenths - run.rival.tenths);
      } else {
        const isle = snapshotIsland(run.log, run.shore);
        if (isle) run.result.isle = isle;
        if (g.clears) run.result.clears = g.clears;
        run.record = g.count > run.best && g.count > 5;
        if (!run.rival) run.log.hat = droppedHat(g);
        run.best = Math.max(run.best, g.count);
        env.saveBest(run.best, bestKey);
        run.log.rounds++;
        saveLog();
      }
      run.result.copyIndex = copyIndex++;
      run.result.delivered = g.delivered;
      // Celebrate a first delivery too, but only claim a broken record if one existed.
      const bestDelivery = !run.rescue && g.delivered > run.deliveryTarget;
      run.result.deliveryRecord = bestDelivery && run.deliveryTarget > 0;
      run.result.sleepingOrange = g.cats.some(cat => cat.fat && cat.wake > g.time);
      run.result.flooded = g.water >= 1;
      run.result.record = run.record;
      if (recorder) {
        const clip = findRescueClip(recorder, run.result);
        run.result.rescue = clip?.token ?? null;
        if (clip) {
          run.result.rescueTenths = clip.tenths;
          run.result.handoff = clip.handoff;
        }
      }
      env.metrics?.finished(g.time - (run.rescue?.from ?? 0),
        run.rescue ? null : g.count, run.shareLabel ? run.result : null, g.delivered);
      prepareCard = !!env.prepareShare;
      // Preload after round two. Never move the buttons when an ad loads late.
      if (!run.rescue && run.reward && canPrepareStars(run.log) && run.log.day === dayNumber()) {
        run.reward.prepare();
        run.offer = run.log.rounds >= 3 && run.reward.ready;
      }
      env.vibrate(true);
      sound.play(run.result.clears || bestDelivery || run.record ? 'record' : 'lost');
    }
  }
  function frame(stamp) {
    if (!hidden) {
      const now = Number.isFinite(stamp) ? stamp : Date.now();
      const ms = last === undefined ? 0 : Math.max(0, now - last);
      if (run.tiltNotice && !run.paused) run.tiltNotice = Math.max(0, run.tiltNotice - ms);
      if (run.tilt?.enabled) {
        run.tilt.step(ms);
        if (run.tilt.ready) {
          if (run.tiltPending) beginTilt();
          else if (run.g.started && !run.waiting && !run.paused && !run.g.lost) steer(run.g, run.tilt.aim);
        }
      }
      if (!run.g.started && Math.floor(now / 1000) !== Math.floor(last / 1000)) {
        const wall = Date.now();
        if (dayNumber(wall) !== run.log.day) reset(run.rival);
        else run.shore = homeScene(run.log, run.sailedWith, wall);
      }
      if (!run.paused && !run.waiting && last !== undefined) {
        advance(run.g, ms / 1000, run.tilt?.enabled ? run.tilt.aim : undefined);
        if (run.hat) advanceHat(run.hat, run.g);
        if (run.rescue && !run.rescue.saved && Math.round(run.g.time * 10) > run.rival.tenths) {
          run.rescue.saved = true;
          env.metrics?.saved();
        }
        if (recorder && run.g.started && !run.g.lost) capture(recorder, run.g);
        for (const e of run.g.events) onEvent(e);
        run.g.events.length = 0;
        if (run.g.started && !run.g.lost) sound.sail(run.g.time, run.g.angle, run.g.water);
      }
      if (!run.paused || last === undefined) draw(c,art,run,v);
      if (!run.g.started && !run.rival && !run.visiting && run.log.island && run.g.clock > .18 &&
          preparedNight !== run.shore.night) {
        preparedNight = run.shore.night;
        env.prepareIsland?.(run.log, run.shore, art);
      }
      if (prepareCard && run.g.clock - run.g.ended > .72) {
        prepareCard = false;
        env.prepareShare(run.result, art);
      }
      last = now;
    }
    schedule(frame);
  }
  function visibility(background) {
    hidden = background;
    last = undefined;
    if (hidden) {
      contacts.clear();
      run.settingsOpen = resumeAfterSettings = false;
      run.tilt?.stop();
      run.tiltPending = false;
      if (dirty) {
        saveLog();
        if (run.log.best > run.best) env.saveBest(run.log.best, bestKey);
      }
      if (run.g.started && !run.g.lost && !run.waiting) pause(true);
      else { up(pointer); sound.pause(); }
    } else {
      if ((!run.g.started || run.g.lost) && run.log.day !== dayNumber())
        reset(run.g.lost ? run.nextRival : run.rival);
      else if (!run.g.started || run.g.lost) run.shore = homeScene(run.log, run.sailedWith);
      if (!run.paused) sound.resume();
    }
  }
  if (env.rival) invite(env.rival);
  else reset();
  resize();
  draw(c, art, run, v);
  schedule(frame);
  return {
    run, art, down, move, up, visibility, invite,
    cancel(remaining = []) {
      for (const id of contacts) if (!remaining.includes(id)) up(id);
    },
    resize() { resize(); last = undefined; },
  };
}
