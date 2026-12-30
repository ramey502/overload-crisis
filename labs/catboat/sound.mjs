// Short mono samples are made once per audio context. No decoding or timers
// on the game loop, and all parts of a landing share one source and one onset.
const rate = 22050;
const lengths = { start: .28, select: .12, land: .22, heavy: .38, wobble: .31,
  stable: .38, lost: .63, record: .73, celebrate: 1.22, wash: .82 };

function sample(context, kind) {
  const buffer = context.createBuffer(1, Math.ceil(rate * lengths[kind]), rate);
  const data = buffer.getChannelData(0);
  let seed = 731;
  const noise = () => 2 * ((seed = seed * 16807 % 2147483647) / 2147483647) - 1;

  // Damped resonances of a board, or a rising bubble as it breaks free.
  function ring(at, hz, decay, strength, sweep = 0) {
    const end = Math.min(data.length, Math.ceil((at + 6 * decay) * rate));
    const first = Math.round(at * rate);
    for (let i = first; i < end; i++) {
      const t = (i - first) / rate;
      const phase = hz * t + .5 * sweep * t * t;
      data[i] += strength * Math.min(1, t * 500) * Math.exp(-t / decay) * Math.sin(2 * Math.PI * phase);
    }
  }

  // A moving band of filtered surf, with a soft attack and a longer retreat.
  function spray(at, duration, strength, brightness) {
    let low = 0, high = 0;
    const first = Math.round(at * rate), n = Math.round(duration * rate);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      high += (noise() - high) * brightness * (1 - t * .65);
      low += (high - low) * .043;
      data[first + i] += strength * (high - low) * 7 * t * (1 - t) ** 2;
    }
  }

  function wood(at, pitch, gain) {
    ring(at, pitch, .039, .21 * gain);
    ring(at, pitch * 2.38, .022, .11 * gain);
    ring(at, pitch * 4.17, .01, .045 * gain);
    spray(at, .028, .18 * gain, .6);
  }
  function bubbles(at, gain) {
    ring(at, 348, .031, .14 * gain, 2150);
    ring(at + .067, 610, .019, .07 * gain, 3370);
  }

  switch (kind) {
    case 'select': wood(0, 375, .5); break;
    case 'start': bubbles(0, .85); break;
    case 'land':
    case 'heavy': {
      const heavy = kind === 'heavy';
      wood(0, heavy ? 155 : 297, heavy ? 1.23 : .78);
      wood(.041, heavy ? 174 : 318, .34);
      if (heavy) spray(.043, .29, .17, .32);
      break;
    }
    case 'wash':
      spray(0, .81, .11, .135);
      spray(.11, .31, .035, .31);
      break;
    case 'wobble':
      // Timber straining in a succession of short slips.
      for (let i = 0; i < 9; i++) {
        const t = .014 * i + .0016 * i * i;
        ring(t, 234 - 11 * i, .017, .10 * Math.sin((i + 1) * .314), -380);
      }
      spray(0, .28, .11, .18);
      break;
    case 'stable':
      ring(0, 475, .06, .105);
      bubbles(.041, .9);
      break;
    case 'celebrate':
      // A brass ship's bell and two bursts of sea spray.
      wood(0, 310, .6);
      for (const [frequency, strength] of [[843, .14], [1695, .056], [2331, .026], [3520, .014]])
        ring(.045, frequency, .218, strength);
      for (const at of [.22, .57]) {
        spray(at, .51, .21, .63);
        bubbles(at + .11, .65);
      }
      break;
    case 'record':
    case 'lost':
      ring(0, 168, .075, .19, -226);
      spray(.015, .53, .29, .44);
      bubbles(.14, .88);
      if (kind === 'record') {
        ring(.28, 790, .073, .115);
        ring(.28, 1584, .045, .032);
      }
  }
  // The shortest clips may cut through a resonance. Taper their last 6 ms.
  for (let i = 1; i <= 132; i++) data[data.length - i] *= i / 132;
  return buffer;
}

// Both hosts supply the same canonical 12 kHz mono PCM WAV. Avoid native
// decodeAudioData differences and keep the loop points sample accurate.
function decodeLoop(context, bytes) {
  const view = new DataView(bytes);
  if (view.byteLength <= 44 || view.getUint32(0) !== 0x52494646 ||
      view.getUint32(8) !== 0x57415645 || view.getUint16(20, true) !== 1 ||
      view.getUint16(22, true) !== 1 || view.getUint32(24, true) !== 12000 ||
      view.getUint16(34, true) !== 16 || view.getUint32(40, true) !== view.byteLength - 44 ||
      view.byteLength % 2) return null;
  const buffer = context.createBuffer(1, (view.byteLength - 44) / 2, 12000);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(44 + i * 2, true) / 32768;
  return buffer;
}

const idleLevel = .32, sailingLevel = .43;

export function createSound(makeContext = () => new (window.AudioContext || window.webkitAudioContext)(),
  loadMusic, options = {}) {
  let context, unlocked = false, paused = false, nextWash = 0;
  let musicEnabled = options.music !== false, effectsEnabled = options.effects !== false;
  const samples = new Map(), playing = new Map();
  let underway = false, loading = false, loop, music, offset = 0, level = idleLevel;

  function setLevel(value) {
    level = value;
    if (!music) return;
    const param = music.gain.gain;
    const now = context.currentTime || 0;
    music.adjustAt = now + .2;
    try {
      if (param.setTargetAtTime) param.setTargetAtTime(value, now, .12);
      else param.value = value;
    } catch {
      try { param.value = value; } catch {}
    }
  }

  function startMusic() {
    if (!loadMusic || !unlocked || paused || !musicEnabled || music || loading ||
        !context?.createGain || !context.createBuffer || !context.createBufferSource) return;
    if (!loop) {
      loading = true;
      // Keep file access off the first touch. A failed or malformed read
      // can be retried on the next gesture without polling from sail().
      setTimeout(async () => {
        try {
          if (paused || !musicEnabled) return;
          loop = decodeLoop(context, await loadMusic());
        } catch {} finally { loading = false; }
        if (loop) startMusic();
      }, 24);
      return;
    }
    try {
      const source = context.createBufferSource(), gain = context.createGain();
      const now = context.currentTime || 0;
      music = { source, gain, since: now };
      source.buffer = loop;
      source.loop = true;
      source.connect(gain);
      gain.connect(context.destination);
      gain.gain.value = 0;
      setLevel(level);
      source.start(now, offset);
    } catch { stopMusic(); }
  }

  function stopMusic() {
    if (!music) return;
    const { source, gain, since } = music;
    music = null;
    const elapsed = Math.max(0, (context.currentTime || 0) - since);
    offset = (offset + elapsed) % loop.duration || 0;
    try { source.stop(); } catch {}
    try { source.disconnect(); } catch {}
    try { gain.disconnect(); } catch {}
  }

  function release(source, stop) {
    const gain = playing.get(source);
    playing.delete(source);
    if (stop) try { source.stop(); } catch {}
    try { source.disconnect(); } catch {}
    try { gain?.disconnect(); } catch {}
  }
  function stopEffects() {
    for (const source of playing.keys()) release(source, true);
  }
  function activate() {
    if (!unlocked || paused || (!effectsEnabled && !musicEnabled)) return;
    try {
      if (context?.state === 'closed') {
        stopMusic();
        stopEffects();
        samples.clear();
        context = loop = null;
      }
      context ||= makeContext();
      if (context.state !== 'running')
        Promise.resolve(context.resume?.()).catch(() => {});
      startMusic();
    } catch {}
  }
  function emit(kind, speed, volume = 1) {
    if (!effectsEnabled || paused || !context?.createBufferSource || !context.createBuffer) return;
    let source;
    try {
      // Bound active nodes even on native hosts which omit the ended callback.
      if (playing.size >= 5) release(playing.keys().next().value, true);
      if (!samples.has(kind)) samples.set(kind, sample(context, kind));
      source = context.createBufferSource();
      source.buffer = samples.get(kind);
      if (source.playbackRate) source.playbackRate.value = speed;
      const gain = volume !== 1 && context.createGain ? context.createGain() : null;
      playing.set(source, gain);
      if (gain) {
        gain.gain.value = volume;
        gain.connect(context.destination);
        source.connect(gain);
      } else source.connect(context.destination);
      source.onended = () => { if (playing.has(source)) release(source, false); };
      source.start(0);
    } catch {
      // Some WeChat hosts expose only part of Web Audio.
      if (source) release(source, true);
    }
  }
  return {
    get musicEnabled() { return musicEnabled; },
    get effectsEnabled() { return effectsEnabled; },
    setMusic(value) {
      musicEnabled = !!value;
      if (musicEnabled) activate();
      else stopMusic();
      return musicEnabled;
    },
    setEffects(value) {
      effectsEnabled = !!value;
      if (effectsEnabled) activate();
      else stopEffects();
      return effectsEnabled;
    },
    unlock() {
      unlocked = true;
      activate();
    },
    pause() {
      paused = true;
      stopMusic();
      stopEffects();
      try { Promise.resolve(context?.suspend?.()).catch(() => {}); } catch {}
    },
    resume() {
      paused = false;
      activate();
    },
    play(kind, strength = 1, heavy = false) {
      // During a crossing the arrival cue must keep the voyage loop alive.
      if (kind === 'arrive') return emit('record', 1, .8);
      if (kind === 'jump') return emit('select', .82 + .15 * strength, 1.2);
      if (kind === 'start' || kind === 'lost' || kind === 'record') {
        stopEffects();
        underway = kind === 'start';
        nextWash = 1.8;
        setLevel(underway ? sailingLevel : idleLevel);
        if (underway) startMusic();
      }
      if (kind === 'land' && (heavy || strength === 4)) kind = 'heavy';
      if (typeof lengths[kind] === 'number') emit(kind, .94 + .12 * Math.random());
    },
    sail(time, angle, water) {
      if (paused || !underway) return;
      const wash = effectsEnabled && time >= nextWash;
      const adjust = musicEnabled && (!music || context.currentTime >= music.adjustAt);
      if (!wash && !adjust) return;
      const pressure = Math.min(1, Math.abs(angle) * 1.7 + water * .7);
      if (adjust) setLevel(sailingLevel - pressure * .21);
      if (!wash) return;
      nextWash = time + 3.2 + Math.random() * .65 - pressure * 2.15;
      emit('wash', .92 + .18 * Math.random(), .32 + pressure * .86);
    },
  };
}
