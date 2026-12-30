import { readFile } from 'node:fs/promises';
import { scoopPlugin as surprise } from '../catboat-surprise/adapter.mjs';

function hook(s,anchor,replacement) {
  if(!s.includes(anchor) || s.indexOf(anchor)!==s.lastIndexOf(anchor))
    throw Error('检查乘浪救场接口 '+anchor);
  return s.replace(anchor,()=>replacement);
}

function bonus(s) {
  s="import {rideWave,liftHull} from '../catboat-lift/lift.mjs';\n"+s;
  s=hook(s,'function landBonus(g,b) {',`function landBonus(g,b) {
  if(b.kind==='wave')rideWave(g,b);`);
  // Reuse the original missed cat, flight and boarding transaction.
  // Only replace the calm-water eligibility check in this isolated build.
  s=hook(s,'if(g.cats.length<2 || g.water || Math.abs(g.angle)>.205)return;',
    'if(!liftHull(g,r,roll(g,g.attempts+80)))return;');
  return hook(s,'  if(g.stumbles<2 || g.hauls-(g.lastHelp??-7)<7 || roll(g,g.attempts+80)%3!==2)return;', '');
}

function art(s) {
  // Surface under the low rail at the impulse, then meet the falling cat
  // at its exact position on the ring. Keep the same release and dive.
  s=hook(s,'const tipX=195+d*(156-32*up-61*down);',`const lift=unit(age/contact);
  const tipX=195+d*(156-32*up-61*down-58*(1-ease(lift)));`);
  s=hook(s,'start+390*(contact-age)', 'start+12*(1-lift)-21*arch(lift)');
  // Underwater silhouette first, then an opaque arc above the foam.
  s=hook(s,'if(age>.16 && down<1)', 'for(let wet=1;wet>=0 && down<1;wet--)');
  s=hook(s,'c.rect(0,0,390,v.water+37);', `const foam=v.water+37;
    if(wet) {
      c.rect(0,foam,390,118);
      c.globalAlpha*=.55*unit(age/.055)*unit((1-down)*4);
    } else c.rect(0,0,390,foam);`);
  s=hook(s,'c.scale(-1.5*d,1.5);','c.scale(-1.7*d,1.7);');
  s=hook(s,'c.rotate(-1.08+.51*up', 'c.rotate(-1.52-1.08*(1-ease(lift))+.95*up');
  return hook(s,'  splash(c,195+151*d,',`  splash(c,195+108*d,v.water+27,unit(age/.32),1.17);
  splash(c,195+151*d,`);
}

export const scoopPlugin={
  name:'catboat-lift',
  setup(build){
    surprise.setup({
      onLoad(options,load) {
        build.onLoad(options,async args=>{
          const input=await load(args);
          if(!input)return;
          return {...input,contents:input.contents.replaceAll("'catboat-surprise-","'catboat-lift-")};
        });
      },
    });
    build.onLoad({filter:/catboat-surprise\/(bonus|art)\.mjs$/}, async({path})=>{
      const apply=path.endsWith('/bonus.mjs')?bonus:art;
      return {contents:apply(await readFile(path,'utf8')),loader:'js'};
    });
  },
};
