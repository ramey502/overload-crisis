import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { scoopPlugin as grip } from '../catboat-grip/adapter.mjs';

function hook(s,anchor,replacement) {
  if (!s.includes(anchor) || s.indexOf(anchor)!==s.lastIndexOf(anchor)) throw Error('检查接猫接口 '+anchor);
  return s.replace(anchor,()=>replacement);
}

// Only this preview swaps in the new contact rules. The original program,
// archives and the previous grip preview retain their own module graphs.
export const scoopPlugin = {
  name:'catboat-catch',
  setup(build) {
    grip.setup({
      onLoad(options,load) {
        build.onLoad(options,async args=>{
          const input=await load(args);
          if(!input)return;
          let s=input.contents.replaceAll("'catboat-grip-","'catboat-catch-");
          if(args.path.endsWith('/boat.mjs')) {
            s=hook(s,"from '../catboat-grip/scoop.mjs'", "from '../catboat-catch/catch.mjs'");
            s=hook(s,'const cat = previewCat(g);',`const cat = previewCat(g);
  if (g.touchdown?.at===g.time) cat.coat=g.touchdown.coat;`);
            s=hook(s,'const until = g.next - g.time;\n  const duration',`const until = g.scoop?.dockAt != null ? g.scoop.dockAt-g.time : g.next - g.time;
  const duration`);
          } else if(args.path.endsWith('/view.mjs')) {
            s=hook(s,"import {drawScoop, scoopHint} from '../catboat-grip/rescue-art.mjs'",
              "import {drawScoop, scoopHint} from '../catboat-catch/art.mjs'");
            s=hook(s,'if (g.lost) return;\n  const wave = g.surgeUntil', 'if (g.lost || (g.scoopMode && (g.short || g.homeAt!=null))) return;\n  const wave = g.surgeUntil');
          } else if(args.path.endsWith('/play.mjs')) {
            s=hook(s,"if (e.type === 'grip')", "if (e.type === 'ring') sound.play('ringDip');\n    if (e.type === 'grip')");
          } else if(args.path.endsWith('/sound.mjs')) {
            s=hook(s,'catchPaws: .155,','catchPaws: .155, ringDip: .21,');
            s=hook(s,"case 'catchPaws':", "case 'ringDip': spray(0,.19,.32,.37); ring(.02,288,.033,.12,-830); break;\n    case 'catchPaws':");
          }
          return {...input,contents:s};
        });
      },
    });
    // Reuse the cached sprites and articulated paws for short saves only.
    const gripArt=fileURLToPath(new URL('../catboat-grip/rescue-art.mjs',import.meta.url));
    build.onLoad({filter:/catboat-grip\/rescue-art\.mjs$/},async({path})=>{
      if(path!==gripArt)return;
      const source=await readFile(path,'utf8');
      return {loader:'js',contents:hook(source,'if(detach<1) float(', 'if(!r.air && detach<1) float(')
        +'\nexport { gotOne, splash };'};
    });
  },
};
