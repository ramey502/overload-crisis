import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { scoopPlugin as previous } from '../catboat-scoop/adapter.mjs';

const base=fileURLToPath(new URL('../catboat',import.meta.url));
function hook(s,a,b) {
  if (!s.includes(a) || s.indexOf(a)!==s.lastIndexOf(a)) throw Error('检查猫船接口 '+a);
  return s.replace(a,()=>b);
}

// Extend the same in-memory preview hooks; never patch the shared sources.
export const scoopPlugin = {
  name:'catboat-grip',
  setup(build) {
    previous.setup({
      onLoad(options,load) {
        build.onLoad(options, async args=>{
          const input=await load(args);
          if (!input) return;
          let s=input.contents.replaceAll('../catboat-scoop/','../catboat-grip/')
            .replaceAll("'catboat-scoop-", "'catboat-grip-");
          if (args.path.endsWith('/play.mjs')) {
            s=hook(s,"sound.play('select'); env.vibrate(false);","sound.play('catchPaws'); env.vibrate(false);");
          }
          if (args.path.endsWith('/view.mjs')) {
            s="import {landingPose, boatDip} from '../catboat-grip/rescue-art.mjs';\n"+s;
            s=hook(s,'const y = v.water - v.scale * (56 + lift','const y = boatDip(g) * v.scale + v.water - v.scale * (56 + lift');
            // When the laser and the gripping paws coincide, draw the laser
            // behind them. The thumb locator remains visible throughout.
            s=hook(s,'    dot(c, lx, ly, 7.7, t);',`    if (!g.scoop || g.aim*g.scoop.cat.side<.68) dot(c, lx, ly, 7.7, t);`);
            s=hook(s,'if (!drawScoop(c, art,',`if (!g.lost && g.scoop && g.aim*g.scoop.cat.side>=.68) {
      const x = g.aim*139;
      dot(c,cx+(x*cos(angle)-2*sin(angle))*v.scale,y+(x*sin(angle)+2*cos(angle))*v.scale,7.7,t);
    }
    if (!drawScoop(c, art,`);
            s=hook(s,'    catPose(c, art, captain ?', '    const arriving=g.touchdown && g.time-g.touchdown.at<.56;\n    if (arriving) { c.save(); landingPose(c,g,cat,s); }\n    catPose(c, art, captain ?');
            s=hook(s,'jostle * (latest.fat ? .85 : .45)), gesture);','jostle * (latest.fat ? .85 : .45)), gesture);\n    if (arriving) c.restore();');
          }
          return {...input,contents:s};
        });
      },
    });
    build.onLoad({filter:/\/(cats|sound)\.mjs$/},async({path:file})=>{
      if (path.dirname(file)!==base) return;
      let s=await readFile(file,'utf8');
      if (file.endsWith('/cats.mjs')) {
        // Use the original cached coat, face, accessories and expression
        // while the arms and kicking legs have independent contact points.
        s=hook(s,'function atlas(art, coat)', 'export function atlas(art, coat)');
        s=hook(s,'patSide, brace = 0','patSide, faceOnly = false, brace = 0');
        s=hook(s,'c.translate(shiver * .75, 0);','c.translate(shiver * .75, 0);\n  if (faceOnly) c.save(); else {');
        s=hook(s,'c.translate(facing * 2.7','}\n  c.translate(facing * 2.7');
      } else {
        s=hook(s,'select: .12,','select: .12, catchPaws: .155,');
        s=hook(s,"case 'select':",`case 'catchPaws':
      wood(0, 478, 1.08);
      wood(.033, 334, .68);
      spray(.008, .115, .20, .48);
      break;
    case 'select':`);
      }
      return {contents:s,loader:'js'};
    });
  },
};
