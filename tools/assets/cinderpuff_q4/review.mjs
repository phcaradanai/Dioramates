import sharp from 'sharp';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const noctule = process.argv.includes('--noctule');
const nimbus = process.argv.includes('--nimbus');
const family = noctule ? 'noctule' : nimbus ? 'nimbus' : 'cinderpuff';
const root = 'reports/art-production/' + family + '-q4/collection/';
const catalog = noctule ? 'assets/references/mons/Noctule/Noctule Collection Creature Catalog.png' : nimbus ? 'assets/references/mons/Nimbus/Nimbus Collection Mascot Catalog.png' : 'assets/references/mons/Cinderpuff/Cinderpuff Collection Character Catalog.png';
const read = path => JSON.parse(fs.readFileSync(path));
const hash = path => createHash('sha256').update(fs.readFileSync(path)).digest('hex');
const roster = read('content/creatures/families.json').families[family].variants;
const notes = noctule ? [
  'Wing tips curve farther down than the print.',
  'The folded ear is fuller at its root.',
  'Spots sit slightly lower along the flank.',
  'Lower wing marks shorten at oblique angles.',
  'Fangs merge with the smile at 64 px.',
  'Far wing rings shorten at gameplay angles.',
  'Wing moons narrow in profile.',
  'The tail tip overlaps the lower wing in profile.',
] : nimbus ? [
  'Lower cloud lobes are slightly deeper.',
  'Drops are narrower. Glints follow the camera.',
  'Forelock sits higher than the printed curl.',
  'Tail spiral foreshortens in profile.',
  'Crown bolts have sharper tips than the print.',
  'Halo has a warmer gold finish.',
  'Rainbow lobes overlap at the gameplay angle.',
  'Opals appear bluer in the shared renderer.',
] : [
  'Horns taper more smoothly than the print.',
  'Tail curl sits higher behind the shoulder.',
  'Smoke curl is tighter. Tail lobes overlap.',
  'Band is smoother. Brows meet the eyes.',
  'Side rays are longer than in the print.',
  'Rear wisp blends into the tail at 64 px.',
  'Mane is more upright. Eyes dim at 64 px.',
  'Gold darkens in shade. Film is tip-weighted.',
];
const status = noctule ? 'NOCTULE Q4 — PENDING FINAL COLLECTION HUMAN APPROVAL' : nimbus ? 'NIMBUS Q4 — PENDING FINAL COLLECTION HUMAN APPROVAL' : 'Q4 — Pending Final Collection Human Approval';
const records = [];
for (const [i, id] of Object.keys(roster).sort().entries()) {
  const dir = root + id + '/';
  const crop = noctule ? {left:[24,400,774,1149][i%4],top:i<4?255:693,width:355,height:i<4?235:222} : nimbus ? { left: [27,400,773,1150][i%4], top: i<4 ? 257 : 694, width: 350, height: i<4 ? 222 : 216 } : { left: [22,397,775,1152][i%4], top: i<4 ? 257 : 695, width: 358, height: i<4 ? 234 : 223 };
  await sharp(catalog).extract(crop).png().toFile(dir+'reference.png');
  const {label, rarity} = roster[id];
  const model = read(dir+'model.json');
  const qa = read(dir+'blender-qa.json');
  const {info,motion} = read(dir+'runtime.json');
  const k = read(dir+'khronos.json').issues;
  assert(qa.pass && !qa.floating.length && !qa.zfighting.length && qa.ground_z===0);
  assert(!k.numErrors && !k.numWarnings && !info.webglError && !motion.webglError);
  assert(motion.turnRadians>0 && motion.walkExcursion>0 && motion.hopPhases.includes('airborne') && motion.hopPhases.at(-1)==='grounded');
  assert.equal(info.materials.reduce((a,b)=>a+b.tris,0),model.totalTris);
  // NativeVariantRig creates an unnamed MeshPhysicalMaterial for the opal override.
  const materialId = m => m.material || (/crystal/.test(m.name) && m.type === 'MeshPhysicalMaterial'
    && m.transmission === .88 && m.iridescence === 1 ? 'runtime-opal' : null);
  assert(info.materials.every(m=>m.uv && materialId(m)));
  if (nimbus || noctule) {
    const glb=fs.readFileSync(model.glb);
    const doc=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
    assert(doc.meshes.every(mesh=>mesh.primitives.every(p=>doc.materials[p.material]?.name)));
    assert(qa.objects[id+'_body'].islands===1 && qa.objects[id+'_body'].boundary_edges===0);
    assert(!qa.warnings.some(w=>!w.includes('eye_') || !w.includes('UV overlap')));
    if (noctule) {
      assert.equal(read(dir+'contact.json').disconnected.length,0);
      assert.notEqual(hash(dir+'game-idle.png'),hash(dir+'game-night.png'));
    }
    assert(model.totalTris<=14000 && info.height<=1 && info.minY===0);
    if (id==='NIM-008') assert(info.materials.find(m=>m.name.endsWith('_crest')).iridescence > .4);
  }
  assert(Math.abs(info.height-model.bounds.height)<.001);
  records.push({id, label, rarity, revision: !noctule && !nimbus && i===7?'Q4 R03':'Q4 R01', status:'candidate',review:status,
    catalogCrop:crop, ...model, blendHash:hash(model.blend), glbHash:hash(model.glb),
    technical:qa.warnings.length?'Pass / stacked eye UVs':'Pass',warnings:qa.warnings,
    materialCount:new Set(info.materials.map(materialId)).size, discrepancy:notes[i]});
}
fs.writeFileSync(root+'manifest.json',JSON.stringify({status,liveRegistration:false,catalog,sha256:hash(catalog),records},null,2)+'\n');

const svg = (w,h,s) => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><g font-family="Segoe UI, Arial">'+s+'</g></svg>');
const text = (x,y,s,size=15,color='#53444b',weight=400) => '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'">'+s+'</text>';
const hues = {common:'#69645c',uncommon:'#627337',rare:'#23699b',epic:'#784c91',legendary:'#946117'};
async function board(file,title,list,cols,shots,w,h,native=false) {
  const cw=w*shots.length+24, ch=h+150, width=cw*cols, height=ch*Math.ceil(list.length/cols)+90;
  const layers=[];
  layers.push({input:svg(width,84,text(22,36,family.toUpperCase()+'   /   '+title,25,'#432e39',700)+text(23,64,status,16)),left:0,top:0});
  for(const [i,r] of list.entries()) {
    const x=i%cols*cw+8,y=84+Math.floor(i/cols)*ch;
    const head=text(12,26,r.id+'   '+r.label,18,'#442e3a',700)+text(12,49,r.rarity.toUpperCase()+'    /    '+r.revision+'    /    '+r.totalTris.toLocaleString('en-US')+' tris',14,hues[r.rarity],700);
    let captions='';
    for (const [j,[shot,label]] of shots.entries()){
      const path=(r.dir||root+r.id+'/')+shot+'.png';
      let pic=sharp(path);
      if(shot.startsWith('game-'))pic=pic.extract({left:152,top:114,width:480,height:430});
      if(!native)pic=pic.resize(w-4,h,{fit:'inside'});
      const {data,info}=await pic.png().toBuffer({resolveWithObject:true});
      layers.push({input:data,left:x+4+j*w+Math.round((w-info.width)/2),top:y+59+Math.round((h-info.height)/2)});
      captions+=text(10+j*w,h+77,label,13,'#795a54',600);
    }
    const footer=text(12,h+101,'QA '+r.technical+'   ·   Human review pending',14)+text(12,h+123,r.discrepancy,14);
    layers.unshift({input:svg(cw-16,ch-10,'<rect width="100%" height="100%" rx="14" fill="#fffdf9"/>'+head+captions+footer),left:x,top:y});
  }
  await sharp({create:{width,height,channels:3,background:'#eee7de'}}).composite(layers).png().toFile(root+file+'.png');
}
for(const [key,shot,title] of [['cycles','hero','Blender Cycles'],['neutral','three-neutral','Three.js studio'],['desktop','game-idle','Desktop habitat']])
  await board(key,title,records,4,[[shot,title]],370,332);
await board('rarity','Rarity progression',records,2,[['reference','Catalog'],['three-clay','Clay'],['three-neutral','Finish']],252,221);
await board('sizes','Gameplay lighting at native size',records,2,[128,96,64].map(n=>['desktop-'+n,n+' px']),216,155,true);
await board('motion','Desktop motion',records,1,['idle','turn','walk','hop','land'].map(s=>['game-'+s,s]),240,215);
for(const r of records) await board(r.id+'/review',r.label,[r],1,[['reference','Catalog'],['hero','Cycles'],['three-neutral','Three.js'],['game-idle','Habitat']],365,345);
if (nimbus || noctule) {
  if (noctule) {
    await board('day-night','Habitat lighting',records,2,[['game-idle','Day'],['game-night','Midnight']],350,296);
    await board('clay','Clay and silhouette',records,2,[['three-clay','Clay'],['silhouette','Silhouette']],310,296);
  }
  await board('silhouettes','Silhouettes',records,4,[['silhouette','Three.js mask']],370,332);
  await board('details','Anatomy and materials',records,4,[['detail','Cycles GLB detail']],370,332);
} else await board('gold','Solstice   /   SolarGold',[
  {...records[7],revision:'Q4 R02',dir:root+'../CIN-008/revision-02/',discrepancy:'Conditional human acceptance of R02 anatomy.'},records[7]
],1,[['horn','Cycles   /   horn'],['tail','Cycles   /   crescent'],['three-neutral','Three.js'],['game-idle','Desktop']],365,340);
