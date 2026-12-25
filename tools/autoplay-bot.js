async (secs)=>{ // autopilot: chases the objective, fights, dodges, equips
 const a=await import('./js/actors.js'),w=await import('./js/world.js'),d=await import('./js/data.js'),f=await import('./js/fps.js');const g=game,S=g.S,B=window.B||={t:0,log:[],deaths:0,lv:0,path:null,nan:0,dq:-1,max:0};
 const n=Math.round(secs/.033),t0=performance.now();
 for(let i=0;i<n;i++){B.t+=.033;const A=g.A,p=S.p;
  if(A.dead){B.deaths++;for(let k=0;k<20;k++)g.step(.033);document.querySelector('#dead').hidden=true;a.respawn();continue}
  if(p.lv!==B.lv||p.quest!==B.dq){B.lv=p.lv;B.dq=p.quest;B.log.push([Math.round(B.t/6)/10,'L'+p.lv,'q'+p.quest,Math.round(A.st.D),A.st.H,'d'+B.deaths])}
  if(i%60===0){for(const k of d.SLOTS){const c=p.bag.filter(x=>x.slot===k).sort((x,y)=>d.itemScore(y)-d.itemScore(x))[0];if(c&&(!p.eq[k]||d.itemScore(c)>d.itemScore(p.eq[k])))p.eq[k]=c}for(const x of p.bag)p.scrap+=d.salvageValue(x);p.bag.length=0;while(p.pts>0){const o=['s0','s1','s2','s3','might','plate','keen','haste','leech'].filter(k=>(p.tal[k]||0)<5);if(!o.length)break;const k=o[Math.random()*o.length|0];p.tal[k]=(p.tal[k]||0)+1;p.pts--}for(const k of d.SLOTS){const it=p.eq[k];if(it&&it.up<4&&p.scrap>d.upCost(it)*2){p.scrap-=d.upCost(it);it.up++}}a.refresh()}
  const e=a.near(A,13,1)[0],melee=p.cls==='vanguard';g.held[0]=0;let tx=null,tz=null;
  const ex=a.staggered();if(ex&&!S.exec)a.execute(ex);
  const seeE=e&&w.sight(A.x,A.z,e.x,e.z);
  if(seeE){g.held[0]=1;const D=Math.hypot(e.x-A.x,e.z-A.z);if(i%25===0)for(let k=1;k<4;k++)a.useSkill(k);if(melee?D>2:D>9){tx=e.x;tz=e.z}else if(!melee&&D<4){tx=2*A.x-e.x;tz=2*A.z-e.z}
   if((e.wind>.4||e.act)&&Math.random()<.06)a.dodge(Math.random()-.5,Math.random()-.5);if(A.hp<A.st.H*.4)a.potion()}
  else{const o=a.objective();if(S.near&&(S.near.type!=='exit'||S.dungeon?.cleared)&&!(S.near.npc&&S.near.npc!=='ila')&&S.near.id!=='exit0'){const q=d.QUESTS[p.quest];if(S.near.type!=='vault'||q&&q.t==='vault'&&q.z===S.near.zone)a.interact();if(S.near?.npc||!document.querySelector('#panel').hidden){document.querySelector('#panel').hidden=true;g.ui.open=null}}
   if(S.dungeon&&o){const G=w.GN,m=S.dungeon.map,ci=Math.round((A.x-w.DX)/3),cj=Math.round(A.z/3),ti=Math.round((o.x-w.DX)/3),tj=Math.round(o.z/3);if(i%15===0||!B.path){const pr=new Int32Array(G*G).fill(-1),q=[tj*G+ti];pr[q[0]]=q[0];for(let h=0;h<q.length;h++){const c=q[h];for(const s of[1,-1,G,-G])if(m[c+s]&&pr[c+s]<0){pr[c+s]=c;q.push(c+s)}}B.path=pr}const nx=B.path[cj*G+ci];if(nx>=0&&nx!==cj*G+ci){tx=w.DX+nx%G*3;tz=(nx/G|0)*3}else{tx=o.x;tz=o.z}}
   else if(o){tx=o.x;tz=o.z}else{if(i%200===0||!B.w)B.w=[A.x+(Math.random()-.5)*80,A.z+(Math.random()-.5)*80];if(Math.hypot(B.w[0],B.w[1])<60)B.w=[A.x*1.3,A.z*1.3];tx=B.w[0];tz=B.w[1]}
   if(!S.dungeon&&o&&d.QUESTS[p.quest]?.t==='vault'&&Math.hypot(o.x-A.x,o.z-A.z)<6&&S.near?.type==='vault')a.interact()}
  let x=0,z=0;if(tx!==null){x=tx-A.x;z=tz-A.z;const l=Math.hypot(x,z)||1;x/=l;z/=l;if(!S.dungeon&&!seeE){B.lx??=A.x;if(i%30===0){if(Math.hypot(A.x-B.lx,A.z-B.lz)<1){B.j=20+Math.random()*50;B.s=Math.random()<.5?1:-1}B.lx=A.x;B.lz=A.z}if(B.j>0){B.j--;const q=x;x=-z*B.s;z=q*B.s}}}
  if(S.fp){let want=seeE?Math.atan2(e.x-A.x,e.z-A.z):(x||z)?Math.atan2(x,z):g.look.yaw,dy=Math.atan2(Math.sin(want-g.look.yaw),Math.cos(want-g.look.yaw));g.look.yaw+=Math.max(-.16,Math.min(.16,dy));g.look.pitch=seeE?Math.atan2(e.y+e.h*.55-A.y-f.EYE,Math.hypot(e.x-A.x,e.z-A.z)):0}
  const c=Math.cos(f.camYaw()),q=Math.sin(f.camYaw());g.stick.x=x*c-z*q;g.stick.y=x*q+z*c;
  const s0=performance.now();g.step(.033);B.max=Math.max(B.max,performance.now()-s0);
  if(!isFinite(A.x+A.z+A.hp+p.xp)){B.nan++;break}
 }
 return {t:B.t/60,ms:(performance.now()-t0)/n,max:B.max,deaths:B.deaths,lv:S.p.lv,q:S.p.quest,qn:S.p.qn,kills:S.p.kills,limbs:S.p.limbs,nan:B.nan,dung:!!S.dungeon,pos:[g.A.x|0,g.A.z|0],en:S.enemies.length,drops:S.drops.length,log:B.log.splice(0)}
}
