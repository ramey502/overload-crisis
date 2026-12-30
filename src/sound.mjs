export function createSound(
  makeContext = () => new (window.AudioContext || window.webkitAudioContext)(),
) {
  let context,
    enabled = true,
    lastImpact = -1;
  const voices = new Set();
  const stopVoices = () => {
    for (const voice of voices) {
      try {
        voice.osc.stop();
      } catch {}
      voice.osc.disconnect();
      voice.volume.disconnect();
    }
    voices.clear();
  };
  const unlock = () => {
    if (!enabled) return;
    try {
      context ||= makeContext();
      if (context.state === 'suspended' || context.state === 'interrupted')
        Promise.resolve(context.resume?.()).catch(() => {});
    } catch {}
  };
  // Some native contexts expose the oscillator API without a state property.
  const audible = () => enabled && context && (context.state == null || context.state === 'running');
  const tone = (frequency, duration, gain, type = 'sine', delay = 0, end = frequency, hold = 0) => {
    if (!audible()) return;
    const at = context.currentTime + delay,
      osc = context.createOscillator(),
      volume = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), at + duration);
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    if (hold) volume.gain.exponentialRampToValueAtTime(gain * 0.46, at + duration * hold);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(volume);
    volume.connect(context.destination);
    osc.start(at);
    osc.stop(at + duration + 0.02);
    const voice = { osc, volume };
    voices.add(voice);
    osc.onended = () => {
      voices.delete(voice);
      osc.disconnect();
      volume.disconnect();
    };
  };
  return {
    unlock,
    get enabled() {
      return enabled;
    },
    pause() {
      stopVoices();
      if (context) Promise.resolve(context.suspend?.()).catch(() => {});
    },
    resume() {
      if (context && enabled) unlock();
    },
    toggle() {
      enabled = !enabled;
      if (!enabled) stopVoices();
      if (enabled) unlock();
      return enabled;
    },
    play(type, strength = 1, heavy = false) {
      if (!audible()) return;
      if (type === 'munch') {
        const pop = 650 + strength * 63;
        tone(pop * .68, .082, .051, 'sine', 0, pop * 1.28);
        tone(pop * 1.75, .072, .015, 'triangle', .024, pop * 2);
      }
      if (type === 'rush') {
        tone(95, .34, .065, 'triangle', 0, 510);
        tone(392, .29, .047, 'sine', .018, 1568);
        tone(1510, .23, .025, 'sine', .17, 1900);
      }
      if (type === 'lower') {
        const duration = Math.min(0.85, 0.36 / strength);
        // A short latch click followed by the pitch of the unwinding cable.
        tone(990, 0.075, 0.044, 'triangle', 0, 450);
        tone(330, 0.095, 0.048, 'sine', 0.012, 196);
        tone(heavy ? 880 : 555, duration, 0.035, 'sine', 0.03, heavy ? 510 : 205, 0.68);
      }
      if (type === 'land') {
        if (heavy) {
          tone(740, 0.24, 0.06, 'sine', 0, 880);
          tone(1318, 0.34, 0.036, 'sine', 0.048);
        } else {
          const root = 290 - Math.min(4, strength) * 24;
          tone(root, 0.17, 0.106, 'sine', 0, root * 0.42, 0.16);
          tone(root * 2.35, 0.11, 0.053, 'triangle', 0.006, root * 1.6);
          tone(830, 0.068, 0.035, 'sine', 0.03, 510);
        }
      }
      if (type === 'hook') {
        tone(392, 0.14, 0.05, 'triangle');
        tone(587, 0.17, 0.044, 'sine', 0.062);
      }
      if (type === 'hoist') {
        tone(260, 0.23, 0.058, 'triangle', 0, 745, 0.35);
        tone(784, 0.18, 0.042, 'sine', 0.13);
      }
      if (type === 'select') tone(500, 0.045, 0.035, 'sine', 0, 650);
      if (type === 'merge') {
        const root = [392, 523, 659, 784, 988, 1175][Math.min(strength - 1, 5)];
        tone(heavy ? 165 : 135, 0.13, 0.076, 'sine', 0, 46);
        tone(root, 0.19, 0.064, 'triangle', 0.008, root * 1.04);
        tone(root * 1.5, 0.21, 0.032, 'sine', 0.036);
        if (heavy) tone(root * 2, 0.25, 0.025, 'sine', 0.07);
      }
      if (type === 'cascade') {
        // Continue the first merge's G. Keep the attack clear at 140 ms per hit.
        const notes = [523, 659, 784, 988, 1175, 1318, 1568];
        const step = Math.max(0, Math.min(notes.length - 1, Math.floor(strength) - 2));
        const note = notes[step];
        tone(heavy ? 245 : 195, 0.1, heavy ? 0.098 : 0.078, 'sine', 0, 55, 0.18);
        tone(note, 0.13, 0.064, 'triangle', 0.006, note, 0.32);
        tone(note * 1.5, 0.115, 0.026, 'sine', 0.026);
        if (step || heavy) tone(note / 2, 0.16, 0.04, 'sine', 0.012);
        if (heavy) tone(1568, 0.19, 0.027, 'sine', 0.066, 2093);
      }
      if (type === 'comeback') {
        // Resolve the upward run with two heartbeat accents and a high C.
        for (const delay of [0.035, 0.196])
          tone(262, 0.14, 0.07, 'sine', delay, 98, 0.17);
        tone(659, 0.16, 0.047, 'triangle', 0.046);
        tone(784, 0.16, 0.047, 'triangle', 0.111);
        tone(1046, 0.29, 0.057, 'sine', 0.196, 1046, 0.32);
        if (strength >= 3) tone(1568, 0.2, 0.026, 'sine', 0.23);
      }
      if (type === 'jackpot') {
        [784, 988, 1318, 1568].forEach((f, i) => tone(f, 0.22, 0.039, 'sine', 0.043 * i));
        tone(196, 0.22, 0.072, 'triangle', 0.02, 73);
      }
      if (type === 'unpack') {
        tone(270, 0.09, 0.09, 'triangle', 0, 60);
        tone(710, 0.065, 0.045, 'sine', 0.03, 1120);
        tone(1830, 0.028, 0.016, 'triangle', 0.014, 280);
      }
      if (type === 'peek') tone(540, 0.12, 0.021, 'sine', 0, 740);
      if (type === 'rewind') {
        tone(740, 0.085, 0.025, 'sine', 0, 554);
        tone(554, 0.15, 0.029, 'sine', 0.047, 659);
      }
      if (type === 'fish') tone(380, 0.3, 0.042, 'triangle', 0, 110);
      if (type === 'link') {
        tone(195, 0.14, 0.065, 'triangle', 0, 60);
        tone(790, 0.15, 0.024);
        tone(1185, 0.19, 0.019, 'sine', 0.061);
      }
      if (type === 'stars') {
        tone(392, 0.36, 0.028, 'triangle', 0);
        [659, 830, 988].slice(0, strength).forEach((f, i) => {
          tone(f, 0.45, 0.039, 'sine', 0.12 + i * 0.13);
          tone(f * 2, 0.15, 0.008, 'sine', 0.125 + i * 0.13);
        });
        if (strength === 3) tone(1318, 0.55, 0.022, 'sine', 0.51);
      }
      if (type === 'spring') tone(185, 0.24, 0.065, 'triangle', 0, 980);
      if (type === 'purr') {
        tone(530, 0.14, 0.035, 'triangle', 0, 820);
        tone(815, 0.27, 0.035, 'triangle', 0.085, 435);
      }
      if (type === 'rotate') tone(360, 0.07, 0.035, 'sine', 0, 550);
      if (type === 'drop') tone(320, 0.12, 0.024, 'sine', 0, 160);
      if (type === 'impact' && context && context.currentTime - lastImpact > 0.06) {
        lastImpact = context.currentTime;
        tone(heavy ? 95 : 145, 0.14, Math.min(0.17, 0.025 + strength * 0.01), 'sine', 0, 45);
        tone(600, 0.035, 0.022, 'triangle', 0, 180);
      }
      if (type === 'stable') {
        tone(620, 0.13, 0.04);
        tone(830, 0.18, 0.035, 'sine', 0.08);
      }
      if (type === 'wobble') {
        const gain = 0.007 + Math.min(1, strength) * 0.009;
        tone(108, 0.2, gain, 'triangle', 0, 72);
        tone(76, 0.18, gain * 0.65, 'triangle', 0.07, 114);
        if (heavy) tone(970, 0.1, 0.007, 'sine', 0.06, 720);
      }
      if (type === 'rescue') {
        tone(125, 0.12, 0.055, 'sine', 0, 64);
        tone(620, 0.14, 0.04, 'sine', 0.08);
        tone(930, 0.2, 0.04, 'sine', 0.16);
      }
      if (type === 'cash') {
        tone(1320, 0.1, 0.025, 'sine', 0.16);
        tone(1760, 0.13, 0.018, 'sine', 0.21);
      }
      if (type === 'dispatch') {
        // The wheel rhythm accelerates, followed by coins landing in the fare.
        for (const delay of [0, 0.14, 0.255, 0.35, 0.43])
          tone(185, 0.12, 0.043, 'triangle', delay, 67);
        [659, 880, 1109, 1318].forEach((f, i) => {
          tone(f, 0.32, 0.044, 'sine', 0.34 + i * 0.086);
          tone(f * 1.5, 0.13, 0.016, 'triangle', 0.35 + i * 0.086);
        });
      }
      if (type === 'departure') {
        for (let i = 0; i < 5; i++) tone(70 + i * 8, 0.19, 0.009, 'triangle', i * 0.17, 50);
      }
      if (type === 'record') {
        [659, 880, 1175].forEach((f, i) => tone(f, 0.2, 0.035, 'sine', i * 0.07));
      }
      if (type === 'lost') {
        tone(230, 0.18, 0.06, 'triangle', 0, 90);
      }
      if (type === 'finished') {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 0.04, 'sine', i * 0.09));
      }
    },
  };
}
