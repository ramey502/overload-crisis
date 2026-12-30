import test from 'node:test';
import assert from 'node:assert/strict';
import { createSound } from '../labs/catboat/sound.mjs';

function audio(loadMusic, options, unlocked = true) {
  const sources = [];
  const context = {
    currentTime: 0,
    destination: {},
    createBuffer(channels, size, rate) {
      const data = new Float32Array(size);
      return { channels, duration: size / rate, getChannelData: () => data };
    },
    createGain() {
      return {
        gain: { setTargetAtTime(value) { this.value = value; } },
        connect() {}, disconnect() { this.disconnected = true; },
      };
    },
    createBufferSource() {
      return {
        playbackRate: {},
        connect(output) { this.output = output; },
        start(time, offset) { this.offset = offset; sources.push(this); },
        stop() { this.stopped = true; },
        disconnect() { this.disconnected = true; },
      };
    },
  };
  const sound = createSound(() => context, loadMusic, options);
  if (unlocked) sound.unlock();
  return { sound, sources, context };
}

test('a landing uses one cached mono clip and a heavy cat sounds distinct', () => {
  const { sound, sources } = audio();
  sound.play('land');
  sound.play('land');
  sound.play('land', 1, true);
  assert.equal(sources.length, 3);
  assert.equal(sources[0].buffer, sources[1].buffer);
  assert.ok(sources[2].buffer.duration > sources[0].buffer.duration);
  for (const kind of ['start', 'select', 'wobble', 'stable', 'lost', 'record']) sound.play(kind);
  assert.equal(sources.length, 9);
  for (const { buffer } of sources) {
    const samples = buffer.getChannelData(0);
    assert.equal(buffer.channels, 1);
    assert.ok(samples.some(v => Math.abs(v) > .05));
    assert.ok(samples.every(v => Math.abs(v) < .5));
    assert.ok(Math.abs(samples.at(-1)) < .001);
  }
});

test('surf is intermittent, swells at the rail and stops on pause, mute or a new round', () => {
  const { sound, sources } = audio();
  sound.play('start');
  for (let i = 0; i < 240; i++) sound.sail(i / 60, 0, 0);
  assert.equal(sources.length, 2);
  const calm = sources[1];
  calm.onended();
  assert.ok(calm.disconnected && calm.output.disconnected);
  sound.sail(6, .38, .8);
  const rough = sources[2];
  assert.equal(rough.buffer, calm.buffer);
  assert.ok(rough.output.gain.value > calm.output.gain.value);
  sound.pause();
  assert.ok(rough.stopped && rough.output.disconnected);
  sound.sail(20, .4, 1);
  sound.play('land');
  assert.equal(sources.length, 3);
  sound.resume();
  sound.play('lost');
  sound.play('start');
  assert.ok(sources[3].stopped);
  assert.equal(sound.setEffects(false), false);
  assert.ok(sources[4].stopped);
  sound.play('stable');
  assert.equal(sources.length, 5);
  assert.equal(sound.setEffects(true), true);
  sound.sail(2, 0, 0);
  assert.equal(sources.length, 6);
});

test('missing native audio APIs and absent ended callbacks never stall the next cue', () => {
  for (const make of [() => { throw Error(); }, () => ({}), () => ({
    createBufferSource() {}, createBuffer() { throw Error(); }, suspend() { throw Error(); },
  })]) {
    const sound = createSound(make);
    sound.unlock();
    sound.play('start');
    sound.sail(10, 0, 0);
    sound.pause();
    sound.resume();
  }
  const { sound, sources } = audio();
  for (let i = 0; i < 100; i++) sound.play('land');
  assert.equal(sources.length, 100);
  assert.ok(sources.filter(s => !s.disconnected).length <= 5);
  sound.pause();
  assert.ok(sources.every(s => s.disconnected));
});

const waitForLoad = () => new Promise(resolve => setTimeout(resolve, 40));
function testWav() {
  const wav = Buffer.alloc(44 + 24000);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(12000, 24);
  wav.writeUInt32LE(24000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  wav.writeInt16LE(-16384, 46);
  return wav.buffer;
}

test('first touch starts one quieter loop through home, play, results and quick retries', async () => {
  let loads = 0;
  const { sound, sources, context } = audio(async () => { loads++; return testWav(); }, {}, false);
  assert.equal(sound.musicEnabled, true);
  assert.equal(sound.effectsEnabled, true);
  sound.resume();
  await waitForLoad();
  assert.equal(loads, 0);
  sound.unlock();
  sound.unlock();
  sound.play('select');
  assert.equal(loads, 0);
  await waitForLoad();
  const first = sources.find(s => s.loop);
  assert.equal(first.buffer.getChannelData(0)[1], -.5);
  const idle = first.output.gain.value;
  assert.ok(idle > 0);
  sound.play('start');
  const sailing = first.output.gain.value;
  assert.ok(sailing > .32 && sailing > idle);
  context.currentTime = 2.5;
  sound.sail(2.5, .38, 1);
  assert.ok(first.output.gain.value > 0 && first.output.gain.value < idle);
  for (const result of ['lost', 'record']) {
    sound.play(result);
    assert.equal(first.output.gain.value, idle);
    sound.unlock();
    sound.play('start');
    assert.equal(first.output.gain.value, sailing);
  }
  assert.ok(!first.stopped);
  assert.equal(sources.filter(s => s.loop).length, 1);
  assert.equal(loads, 1);
});

test('either channel can be toggled without stopping or restarting the other', async () => {
  const { sound, sources, context } = audio(testWav, { music: false });
  sound.play('start');
  await waitForLoad();
  assert.equal(sound.musicEnabled, false);
  assert.equal(sources.length, 1);
  assert.equal(sound.setMusic(true), true);
  await waitForLoad();
  const [cue, first] = sources;
  assert.ok(first.loop && !cue.stopped);
  context.currentTime = .25;
  sound.setMusic(false);
  assert.ok(first.stopped && !cue.stopped);
  sound.play('land');
  const land = sources.at(-1);
  sound.setMusic(true);
  const loop = sources.at(-1);
  assert.ok(loop.loop && !land.stopped);
  assert.equal(loop.offset, .25);
  const level = loop.output.gain.value;
  sound.setEffects(false);
  assert.equal(sound.effectsEnabled, false);
  assert.ok(land.stopped && !loop.stopped);
  sound.play('land');
  context.currentTime = 2;
  sound.sail(2, .38, 1);
  assert.ok(loop.output.gain.value < level);
  assert.equal(sources.at(-1), loop);
  sound.setEffects(true);
  sound.play('land');
  assert.equal(sources.at(-1).buffer, land.buffer);
  assert.ok(!loop.stopped);
});

test('pause and background stay silent through settings and resume from the previous beat', async () => {
  const { sound, sources, context } = audio(testWav, { effects: false });
  sound.play('start');
  await waitForLoad();
  assert.equal(sources.length, 1);
  const [first] = sources;
  assert.ok(first.loop);
  context.currentTime = 2.5;
  sound.pause();
  sound.unlock();
  sound.setMusic(false);
  sound.setMusic(true);
  sound.setEffects(true);
  sound.play('select');
  assert.equal(sources.length, 1);
  assert.ok(first.stopped && first.disconnected && first.output.disconnected);
  context.currentTime = 8;
  sound.resume();
  sound.unlock();
  assert.equal(sources.length, 2);
  assert.equal(sources[1].offset, .5);
  context.currentTime = 8.25;
  sound.play('record');
  sound.pause();
  assert.ok(sources.every(s => s.stopped));
  context.currentTime = 12;
  sound.resume();
  assert.equal(sources.at(-1).offset, .75);
  assert.equal(sources.at(-1).buffer, first.buffer);
});

test('late loads respect pause, music settings and the current scene', async () => {
  for (const state of ['pause', 'mute', 'results']) {
    let resolve;
    const pending = new Promise(ready => { resolve = ready; });
    const { sound, sources } = audio(() => pending);
    sound.play('start');
    await waitForLoad();
    sound.play('lost');
    if (state === 'pause') sound.pause();
    if (state === 'mute') sound.setMusic(false);
    resolve(testWav());
    await pending;
    if (state !== 'results') assert.ok(!sources.some(s => s.loop));
    if (state === 'pause') sound.resume();
    if (state === 'mute') sound.setMusic(true);
    assert.equal(sources.filter(s => s.loop).length, 1);
    const loop = sources.find(s => s.loop);
    const idle = loop.output.gain.value;
    sound.play('start');
    assert.ok(loop.output.gain.value > idle);
  }
});

test('offline and malformed music leave effects available and retry on the next gesture', async () => {
  let loads = 0;
  const { sound, sources } = audio(async () => {
    if (++loads === 1) throw Error('offline');
    if (loads === 2) return new ArrayBuffer(4);
    return testWav();
  });
  sound.play('start');
  await waitForLoad();
  sound.play('land');
  assert.equal(sources.length, 2);
  sound.unlock();
  sound.unlock();
  await waitForLoad();
  assert.equal(loads, 2);
  assert.equal(sources.length, 2);
  sound.unlock();
  await waitForLoad();
  assert.equal(loads, 3);
  assert.ok(sources.at(-1).loop);
});

test('dock and offshore awards preserve sailing volume until the actual result', async () => {
  const { sound, sources } = audio(async () => testWav());
  sound.play('start');
  await waitForLoad();
  const loop = sources.find(source => source.loop);
  assert.ok(loop);
  const level = loop.output.gain.value;
  sound.play('arrive');
  sound.play('celebrate');
  assert.ok(!loop.stopped);
  assert.equal(loop.output.gain.value, level);
  assert.ok(sources.at(-1).buffer.duration > 1);
  assert.ok(sources.at(-1).buffer.getChannelData(0).every(v => Math.abs(v) < .5));
  sound.play('record');
  assert.ok(!loop.stopped);
  assert.ok(loop.output.gain.value < level);
});

test('consecutive jumps reuse one effect with rising pitch and respect mute', () => {
  const { sound, sources } = audio();
  for (let n = 1; n <= 5; n++) sound.play('jump', n);
  assert.equal(sources.length, 5);
  for (let i = 1; i < 5; i++) {
    assert.equal(sources[i].buffer, sources[0].buffer);
    assert.ok(sources[i].playbackRate.value > sources[i - 1].playbackRate.value);
  }
  sound.setEffects(false);
  sound.play('jump', 2);
  assert.equal(sources.length, 5);
});
