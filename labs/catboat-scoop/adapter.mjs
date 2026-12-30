import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const base = fileURLToPath(new URL('../catboat', import.meta.url));
// Insert the small experimental hooks into the in-memory bundle only. Stop
// if the upstream anchor moves, rather than silently previewing half a mode.
function hook(source, before, after) {
  const at = source.indexOf(before);
  if (at < 0 || at !== source.lastIndexOf(before)) throw new Error('检查原版接口 ' + before);
  return source.slice(0,at) + after + source.slice(at+before.length);
}
export const scoopPlugin = {
  name:'catboat-scoop',
  setup(build) {
    build.onLoad({filter:/\/(boat|view|play|daily|wechat|web-tilt)\.mjs$/}, async ({path:file}) => {
      if (path.dirname(file) !== base) return;
      let s = await readFile(file,'utf8');
      // The preview has its own first crossing, high scores, island and settings.
      s = s.replace(/'catboat-(days|record|audio|tilt)-v1'/g, "'catboat-scoop-$1-v1'");
      switch (path.basename(file)) {
        case 'boat.mjs':
          s = "import {boardingDue, samplePull} from '../catboat-scoop/scoop.mjs';\n" +
            hook(s, 'if (g.time >= g.next) board(g);','if (boardingDue(g, previewCat, exitTime)) board(g);');
          s = hook(s, 'g.aim = clamp(x, -1, 1);', 'g.aim = clamp(x, -1, 1); if (g.scoop) samplePull(g);');
          break;
        case 'play.mjs':
          s = hook(s, 'run.seed = rival?.seed', 'if (!rival && !shared) run.g.scoopMode = true;\n    run.seed = rival?.seed');
          s = hook(s, "if (e.type === 'jump') sound.play", "if (e.type === 'grip') { sound.play('select'); env.vibrate(false); }\n    if (e.type === 'jump') sound.play");
          break;
        case 'view.mjs':
          s = "import {drawScoop, scoopHint} from '../catboat-scoop/rescue-art.mjs';\n"+s;
          s = hook(s,'if (g.started && g.next - g.time < FLIGHT)', 'if (g.started && (!g.scoop || g.scoop.jump!=null) && g.next - g.time < FLIGHT)');
          s = hook(s,'boarder(c, art, g, v, angle, y);',
            'if (!drawScoop(c, art, g, v, angle, y, catPose, sizeOf)) boarder(c, art, g, v, angle, y);');
          s = hook(s,'if (stillTipping > WARN * .81', 'if (!scoopHint(c, g, pad, tilt, label, chevrons)) {\n  if (stillTipping > WARN * .81');
          s = hook(s,'// A second locator', '}\n  // A second locator');
          break;
      }
      return {contents:s, loader:'js'};
    });
  },
};
