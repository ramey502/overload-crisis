import { readFile } from 'node:fs/promises';
import { scoopPlugin as fling } from '../catboat-fling/adapter.mjs';

function hook(s,anchor,replacement) {
  if(!s.includes(anchor) || s.indexOf(anchor)!==s.lastIndexOf(anchor))
    throw Error('检查成群接猫接口 '+anchor);
  return s.replace(anchor,()=>replacement);
}

function physics(s) {
  s=hook(s,'import {boardingDue, dock,', "import {groupDue as boardingDue, groupApproach} from '../catboat-pack/pack.mjs';\nimport {dock,");
  s=hook(s,'if (g.count + 1 !== g.nextPickup) return null;',
    'if (g.pack || g.scoop?.pack) return groupApproach(g);\n  if (g.count + 1 !== g.nextPickup) return null;');
  // The lead goes straight for the light, leaving the rail free for the others.
  s=hook(s,'cat.wake = (arriving ||','cat.wake = (g.pack || arriving ||');
  return s;
}

function floatArt(s) {
  s="import {drawPack,travel} from '../catboat-pack/art.mjs';\n"+s;
  s=hook(s,'156+85*(1-unit','156+travel(r.pack)*(1-unit');
  s=hook(s,'156+90*away*away','156+(b.pack?travel(b.pack):90)*away*away');
  s=hook(s,'  drift(c,art,g,v,pose,sizeOf);','  drawPack(c,art,g,v,angle,y,pose,sizeOf);\n  drift(c,art,g,v,pose,sizeOf);');
  s=hook(s,'  ring(c,x,water,s,d,','  if(!b.pack) ring(c,x,water,s,d,');
  s=hook(s,'  ring(c,x+d*exit*83,','  if(!r.pack) ring(c,x+d*exit*83,');
  s=hook(s,'const small=Math.min(1.05,size);','const small=r.pack?.friends.length ? .79 : Math.min(1.05,size);');
  s=hook(s,'const s=mix(small,size,ease(finish));','const s=mix(small,size,r.pack?ease(unit(f*1.7)):ease(finish));');
  return s;
}

export const scoopPlugin = {
  name:'catboat-pack',
  setup(build) {
    fling.setup({
      onLoad(options,load) {
        build.onLoad(options,async args=>{
          const input=await load(args);
          if(!input)return;
          let s=input.contents.replaceAll("'catboat-fling-","'catboat-pack-");
          if(args.path.endsWith('/boat.mjs'))s=physics(s);
          if(args.path.endsWith('/play.mjs'))s=hook(s,"sound.play('land', 1, e.cat.fat);",
            "if(e.follow) sound.play('patter',e.follow); else sound.play('land', 1, e.cat.fat);");
          if(args.path.endsWith('/sound.mjs'))s=hook(s,"if (kind === 'plop')",
            "if(kind==='patter') return emit('land',1+.17*strength,.91);\n      if (kind === 'plop')");
          return {...input,contents:s};
        });
      },
    });
    build.onLoad({filter:/catboat-catch\/art\.mjs$/},async({path})=>
      ({contents:floatArt(await readFile(path,'utf8')),loader:'js'}));
  },
};
