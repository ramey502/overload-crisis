// A visitor sees the sender's beach, never a copy of their save. A single
// resident and the first pair are visually distinct before the first house.
const stages = [1, 2, 10, 50, 100, 300, 1000];
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const props = ['hammock', 'lamp', 'driftwood', 'flag', 'night'];

function valid(total, learned, scene) {
  return Number.isSafeInteger(total) && total > 0 && typeof learned === 'boolean' &&
    Number.isInteger(scene?.routine) && scene.routine >= 0 && scene.routine < 3 &&
    props.every(key => typeof scene[key] === 'boolean');
}

// Keep local artwork and copy stable while the next run changes the island.
export function snapshotIsland(log, scene) {
  const total = log?.island, learned = log?.learned;
  if (!valid(total, learned, scene)) return;
  const { hammock, lamp, driftwood, flag, night, routine, fresh } = scene;
  return { total, learned, scene: { hammock, lamp, driftwood, flag, night, routine,
    fresh: Number.isInteger(fresh) && fresh >= 0 && fresh <= 15 ? fresh : 0 } };
}

// Version, stage + routine, six appearance flags, check digit. This catches
// transcription errors only. A shared island is never evidence of progress.
const check = (view, flags) => alphabet[(view * 7 + flags * 13 + 1) & 63];

export function encodeIsland(isle) {
  if (!isle || !valid(isle.total, isle.learned, isle.scene)) return '';
  let stage = 0;
  while (stage + 1 < stages.length && isle.total >= stages[stage + 1]) stage++;
  const view = stage * 3 + isle.scene.routine;
  let flags = isle.learned ? 32 : 0;
  for (let i = 0; i < props.length; i++) if (isle.scene[props[i]]) flags |= 1 << i;
  return '1' + alphabet[view] + alphabet[flags] + check(view, flags);
}

export function decodeIsland(text) {
  if (typeof text !== 'string' || text.length !== 4 || text[0] !== '1') return;
  const view = alphabet.indexOf(text[1]), flags = alphabet.indexOf(text[2]);
  if (view < 0 || view >= stages.length * 3 || flags < 0 || text[3] !== check(view, flags)) return;
  const scene = { routine: view % 3, fresh: 0 };
  for (let i = 0; i < props.length; i++) scene[props[i]] = !!(flags & (1 << i));
  return { total: stages[Math.floor(view / 3)], learned: !!(flags & 32), scene };
}
