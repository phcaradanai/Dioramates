import fs from 'node:fs'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import validator from 'gltf-validator'

const dir='reports/art-production/celestip-optics'
const json=name=>JSON.parse(fs.readFileSync(dir+'/'+name+'.json','utf8').replace(/^\uFEFF/,''))
const sha=path=>crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex')
const before=json('before/PIP-009/runtime'),after=json('after/PIP-009/runtime')
const qa=json('blender-qa')
assert(qa.pass&&!qa.errors.length&&!qa.zfighting.length&&!qa.floating.length)
assert.deepEqual(Object.values(json('CUR-010-q4-source.blend')),Object.values(json('PIP-009-q4-source.blend')))
assert.deepEqual(json('before/pair-bounds'),json('after/pair-bounds'))
assert.deepEqual(json('before/PIP-006/runtime'),json('after/PIP-006/runtime'))
const {materials, ...scene}=after
const {materials:old, ...original}=before
assert.deepEqual(scene,original)
assert.equal(scene.glError,0)
assert.equal(materials.length,13)
const gems=materials.filter(m=>m.program==='celestip-opal-v1')
assert.equal(gems.length,7)
for(const [i,m] of materials.entries()){
  assert.equal(m.mesh,old[i].mesh)
  if(gems.includes(m)){
    assert.deepEqual(m.ranges.color,[[1,1],[1,1],[1,1]])
    assert(m.ranges.color_1.every(([min,max])=>min<max))
    assert.equal(m.transmission,.88)
    assert.equal(m.roughness,.055)
    assert.equal(m.coat,1)
  }else if(m.mesh==='PIP-009_body'){
    assert.equal(m.program,'celestip-satin-v1')
    assert.equal(m.base,'srgb')
    assert.equal(m.orm,'')
    assert.equal(m.baseSize,2048)
    assert.equal(m.ormSize,1024)
  }else assert.deepEqual(m,old[i])
}
const skills={}
for(const skill of ['blender-pbr-materials','threejs-materials','blender-asset-qa']){
  const path='.agents/skills/'+skill+'/SKILL.md'
  skills[path]=sha(path)
}
const locked=JSON.parse(fs.readFileSync(dir+'/../pipkin-q4-approval-registry.json')).modelFreeze.sha256
for(const [path,sum] of Object.entries(locked))assert.equal(sha(path),sum,path)
const models={}
for(const id of ['PIP-006','PIP-009']){
  const file='public/assets/creature/variants/pipkin/'+id+'.runtime.glb'
  const result=await validator.validateBytes(new Uint8Array(fs.readFileSync(file)),{uri:id+'.runtime.glb',writeTimestamp:false})
  const {numErrors,numWarnings,numInfos}=result.issues
  assert.equal(numErrors+numWarnings,0)
  const renders={}
  for(const view of ['side','runtime','turn',128,96,64]){
    const hashes=['before','after'].map(k=>sha(dir+'/'+k+'/'+id+'/'+view+'.png'))
    assert.equal(hashes[0]===hashes[1],id==='PIP-006',id+'/'+view)
    renders[view]=hashes
  }
  models[id]={sha256:sha(file),triangles:result.info.totalTriangleCount,numErrors,numWarnings,numInfos,renders}
}
const summary={status:'optical review pending',skills,frozenFiles:Object.keys(locked).length,matchedBlenderCrystalGraphs:true,
  blenderWarnings:qa.warnings.length,scene,opalMeshes:gems.map(m=>m.mesh),models}
fs.writeFileSync(dir+'/verification.json',JSON.stringify(summary,null,2)+'\n')
console.log('Passed. Both GLBs valid, all six Snowdrop PNGs identical, seven pigment layers active.')
