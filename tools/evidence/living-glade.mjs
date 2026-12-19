import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';
const [tag,exe] = process.argv.slice(2);
const c=loadContent();
const out=path.resolve('reports/production/living-glade',tag);
fs.mkdirSync(out,{recursive:true});
for(const [size,quality] of [['standard','medium'],['mini','low'],['max','high']]){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'glade-'));
 const save=newSave(Date.now());
 save.onboarding='done';
 save.collection.slots=3;
 save.creatures=[['curlet','CUR-001'],['pipkin','PIP-001'],['puddlim','PUD-001']].map(([species,variant],i)=>({id:'fixture-'+i,species,variant,rarity:c.families.families[species].variants[variant].rarity,name:species,spawnTile:c.scene.creatures[0].spawnTile,isNew:false,active:true,skinId:null}));
 fs.writeFileSync(path.join(profile,'save.json'),JSON.stringify(save));
 fs.writeFileSync(path.join(profile,'settings.json'),JSON.stringify({windowPreset:size,performance:{graphicsQuality:quality,adaptiveGraphics:false,focusedFps:60,unfocusedFps:60}}));
 const reel=tag==='reel';
 const [width,height]={standard:[640,600],mini:[480,460],max:[960,720]}[size];
 const app=await _electron.launch({...(reel?{recordVideo:{dir:out,size:{width,height}}}:{}),executablePath:exe,args:['--trial=gacha'],env:{...process.env,PB_USER_DATA:profile},timeout:30000});
 const errors=[];let video;
 try{
 const page=await app.firstWindow();
 page.on('pageerror',e=>console.log(String(e)) || errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-800))});
 if(reel){
   video=page.video();
   await page.waitForFunction(()=>window.pb?.world?.agents?.length===3);
   await page.waitForTimeout(1800);
   const route=await page.evaluate(()=>{
     const w=pb.world,[a,b,d]=w.agents;
     for(const [friend,x,z] of [[a,0,1.55],[b,2.25,3.5],[d,2.6,2]]){
       friend.teleport(w.nav.nearestWalkable(x,z,Infinity));
       friend.paused=true; // Hold autonomous choices during this scripted walk, keeping steering, pose and Rapier live.
       friend.brain.interrupt(18);friend.yaw=Math.PI/4;
     }
     const ok=a.gatherAt(1.5,0,3.5,16);
     const log=w.physical.layout.colliders.find(c=>c.id==='sakura.s');
     const samples=window.samples=[];
     const feet=a.rig.pickables.filter(m=>/_foot_/.test(m.name));
     window.monitor=setInterval(()=>{
       samples.push([w.time,a.pos.x,a.pos.z,a.yaw,a.speed,a.physical.intersectsStatic(),w.worldCamera.viewHeight,w.worldCamera.target.x,w.worldCamera.target.z,w.wind.values.envelope,b.pos.x,b.pos.z,...feet.map(m=>m.position.z)]);
     },100);
     return {ok,log,path:a.pathPoints(),size:[innerWidth,innerHeight],quality:w.graphicsQuality};
   });
   const wait=ms=>page.waitForTimeout(ms);
   await wait(1200);
   await page.mouse.move(width*.4,height*.64);
   for(let n=0;n<6;n++){await page.mouse.wheel(0,-120);await wait(110)}
   await wait(900);
   await page.mouse.move(width*.53,height*.47);await page.mouse.down();
   await page.mouse.move(width*.58,height*.41,{steps:24});await page.mouse.up();
   await wait(4700);
   await page.evaluate(()=>{
     const w=pb.world,[a,b]=w.agents;
     b.gatherAt(a.pos.x+.68,a.pos.y,a.pos.z,7);
     b.glanceAt(a.pos.x,a.pos.y+.3,a.pos.z,2);
     a.glanceAt(b.pos.x,b.pos.y+.3,b.pos.z,2);
   });
   await wait(3900);
   await page.evaluate(()=>{
     const w=pb.world,[a]=w.agents;
     for (const friend of w.agents) friend.paused=false;
     w.poke(a);
   });
   await wait(1800);
   for(let n=0;n<6;n++){await page.mouse.wheel(0,120);await wait(100)}
   await wait(1400);
   const samples=await page.evaluate(()=>{clearInterval(window.monitor);return window.samples});
   fs.writeFileSync(path.join(out,size+'.json'),JSON.stringify({route,samples,errors}));
   console.log(size,route,samples.length,errors);
   continue;
 }
 await page.addInitScript(()=>{
   let state;
   Object.defineProperty(window,'pb',{get:()=>state,set:v=>{
     state=v;
     const w=v.world,advance=w.update.bind(w);
     window.live=false;
     w.update=(...args)=>{if(window.live)advance(...args)};
     window.step=advance;
   }});
 });
 await page.waitForFunction(()=>window.pb?.world); await page.reload();
 await page.waitForFunction(()=>window.pb?.world?.agents?.length>0);
 await page.waitForTimeout(2200);
 const info=await page.evaluate(()=>{
   const w=pb.world;
   w.agents.forEach((a,i)=>{
    const [x,z]=[[2,2],[3,1.5],[1.5,3]][i];
    a.teleport(w.nav.nearestWalkable(x,z,Infinity));a.brain.interrupt(2);a.yaw=Math.PI/4;
   });
   for(let i=0;i<30;i++)window.step(1/60);
   return {size:[innerWidth,innerHeight],quality:w.graphicsQuality,scene:w.content.scene.meta.id,positions:w.agents.map(a=>a.pos.toArray()),camera:w.camera.position.toArray(),projection:w.camera.projectionMatrix.toArray()};
 });
 console.log(size,info);
 await page.waitForTimeout(450);
 const shot=label=>page.screenshot({path:path.join(out,size+'-'+label+'.png')});
 await shot(tag+'-fit');
 if(tag==='D'){
   const before=JSON.parse(fs.readFileSync(path.join(out,'../A',size+'.json'))).info;
   await page.evaluate(b=>{
    const cam=pb.world.camera;
    cam.position.fromArray(b.camera);
    cam.projectionMatrix.fromArray(b.projection);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();cam.updateMatrixWorld();
   },before);
 }
 await page.waitForTimeout(300);
 await shot(tag+'-matched');
 if(tag==='D'){
  for(const [label,edge,strength,shade] of [['off',.56,0,0],['B',.44,.62,0],['C',.72,1,0],['D',.56,.86,.32]]){
   await page.evaluate(v=>pb.world.toyStyle.profile.value.set(...v),[edge,strength,shade]);
   await page.waitForTimeout(300);await shot(label+'-matched');
  }
 }
 await page.evaluate(()=>{window.live=true});
 await page.waitForTimeout(2000);
 const metrics=()=>app.evaluate(({app})=>app.getAppMetrics().map(p=>[p.cpu.percentCPUUsage,p.memory.workingSetSize]));
 await metrics();
 const frames=await page.evaluate(async()=>{
   const w=pb.world,render=w.render.bind(w),samples=[];
   let last=performance.now();
   w.render=()=>{render();const t=performance.now();samples.push([t-last,w.stats.simMs+w.stats.renderMs,w.stats.gpuMs,w.stats.calls]);last=t};
   await new Promise(r=>setTimeout(r,5000));w.render=render;return samples;
 });
 const processes=await metrics();
 fs.writeFileSync(path.join(out,size+'.json'),JSON.stringify({info,frames,processes,errors}));
 if(errors.length)console.log(errors[0]);
 }finally{await app.close();if(video)fs.renameSync(await video.path(),path.join(out,size+'.webm'))}
}
