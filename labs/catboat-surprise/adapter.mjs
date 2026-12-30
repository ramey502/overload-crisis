import { readFile } from 'node:fs/promises';
import { scoopPlugin as pack } from '../catboat-pack/adapter.mjs';

function hook(s,anchor,replacement) {
  if(!s.includes(anchor) || s.indexOf(anchor)!==s.lastIndexOf(anchor))
    throw Error('检查惊喜猫船接口 '+anchor);
  return s.replace(anchor,()=>replacement);
}

function physics(s) {
  s=hook(s,'import {groupDue as boardingDue, groupApproach}',"import {boardingDue,cast,approachFamily} from '../catboat-surprise/bonus.mjs';\nimport {groupApproach}");
  s=hook(s,'return volley(g,trip,launchPose,deliver);','return cast(g,trip,launchPose,deliver,previewCat);');
  s=hook(s,'if (g.pack || g.scoop?.pack) return groupApproach(g);',
    "if (g.scoop?.litter || g.bonus?.kind==='litter') return approachFamily(g);\n  if (g.pack || g.scoop?.pack) return groupApproach(g);");
  s=hook(s,'cat.wake = (g.pack ||', "cat.wake = (g.bonus?.kind==='litter' || g.pack ||");
  return s;
}

function groups(s) {
  // Only change the final float on a litter trip. The orange arrives
  // alone, and her hidden kittens appear only after a successful catch.
  s=hook(s,'let size;', 'let size, hidden=false;');
  s=hook(s,'    return preview(state);',`    const left=state.nextPickup-state.count;
    if(state.treat==='litter' && size===left && left<=3) {
      hidden=true;
      size=1;
      state.fat=true;
    }
    if(state.treat==='wave' && Number.isFinite(left)){
      size=left>3 ? 2 : left;
      state.fat=false;
    }
    return preview(state);`);
  s=hook(s,'if(r && !before && size>1)', 'if(r && !before && hidden) r.litter=true;\n  if(r && !before && size>1)');
  return s;
}

function art(s) {
  s="import {drawBonus} from '../catboat-surprise/art.mjs';\n"+s;
  s=hook(s,'  drift(c,art,g,v,pose,sizeOf);', '  drift(c,art,g,v,pose,sizeOf);\n  drawBonus(c,art,g,v,angle,y,pose,sizeOf);');
  s=hook(s,'  pose(c,art,cat,g.clock,px,py,d*', '  if(!b.rescue || age<FALL) pose(c,art,cat,g.clock,px,py,d*');
  return s;
}

export const scoopPlugin={
  name:'catboat-surprise',
  setup(build){
    pack.setup({
      onLoad(options,load) {
        build.onLoad(options,async args=>{
          const input=await load(args);
          if(!input)return;
          let s=input.contents.replaceAll("'catboat-pack-","'catboat-surprise-");
          if(args.path.endsWith('/boat.mjs'))s=physics(s);
          if(args.path.endsWith('/view.mjs')){
            s="import {backwash} from '../catboat-surprise/art.mjs';\n"+s;
            s=hook(s,'  vessel(c, art, g, v, run.log.stars','  backwash(c,v,g);\n  vessel(c, art, g, v, run.log.stars');
          }
          if(args.path.endsWith('/play.mjs'))s=hook(s,"if (e.type === 'spring')", "if (e.type === 'wave') sound.play('wash');\n    if (e.type === 'spring')");
          if(args.path.endsWith('/catboat-catch/art.mjs'))s=art(s);
          return {...input,contents:s};
        });
      },
    });
    build.onLoad({filter:/catboat-pack\/pack\.mjs$/},async({path})=>
      ({contents:groups(await readFile(path,'utf8')),loader:'js'}));
    build.onLoad({filter:/catboat\/dolphins\.mjs$/},async({path})=>
      ({contents:await readFile(path,'utf8')+'\nexport { dolphin };',loader:'js'}));
  },
};
