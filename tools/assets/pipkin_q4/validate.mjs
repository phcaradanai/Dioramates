import fs from 'node:fs'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import validator from 'gltf-validator'
const dir='reports/art-production/pipkin-q4-candidates'
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const data=load('content/creatures/families.json').families.pipkin.variants
const summary=[]
for(const v of Object.values(data)){
 const id=v.id,base=dir+'/'+id
 const bytes=fs.readFileSync('public/'+v.glb)
 const report=await validator.validateBytes(new Uint8Array(bytes),{uri:id+'.runtime.glb',writeTimestamp:false})
 const {numErrors,numWarnings,numInfos}=report.issues
 fs.writeFileSync(base+'/khronos.json',JSON.stringify(report,null,2))
 console.log(id,numErrors,numWarnings,numInfos,report.issues.messages.filter(m=>m.severity<=1).slice(0,3))
 const native=load(base+'/runtime.json')
 const body=native.materials.find(o=>o.mesh.endsWith('_body'))
 assert.equal(body.base,'srgb')
 assert.equal(body.orm,'')
 assert.equal(body.baseSize,2048)
 assert.equal(body.ormSize,1024)
 if(id==='PIP-009')continue
 const qa=load(base+'/qa.json'), lock=load(base+'/inheritance.json')
 const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)))
 for(const [name,xyz] of Object.entries(lock.sockets)){
    const s=doc.nodes.find(n=>n.name===name)
    assert(s&&[xyz[0],xyz[2],-xyz[1]].every((a,k)=>Math.abs(a-s.translation[k])<1e-5))
 }
 const triangles=Object.values(qa.objects).reduce((s,o)=>s+o.tris,0)
 const closed=['PIP-003','PIP-006','PIP-008'].includes(id)
 assert.equal(native.materials.filter(m=>m.mesh.includes('_eye_')).length,closed?0:2)
 assert.equal(native.materials.filter(m=>m.mesh.includes('_lid_')).length,closed?2:0)
 assert(qa.pass&&!qa.zfighting.length&&!qa.floating.length&&qa.ground_z===0)
 assert(!numErrors&&!numWarnings&&triangles<=14000&&hash(bytes)===lock.glb)
 assert.equal(report.info.totalTriangleCount,triangles)
 assert.equal(v.approval,'approved')
 assert.equal(native.glError,0)
 assert.equal(native.three,'187')
 assert(Math.abs(native.minY)<.00001&&Math.abs(native.worldHeight-lock.height)<.00001)
 summary.push({id,triangles,heightCm:+(lock.height*100).toFixed(2),meshes:Object.keys(qa.objects).length,materials:doc.materials.length,bytes:bytes.length,sha256:hash(bytes),blenderErrors:qa.errors,blenderWarnings:qa.warnings,ground:qa.ground_z,khronos:{numErrors,numWarnings,numInfos}})
}
assert.equal(summary.length,8)
fs.writeFileSync(dir+'/validation.json',JSON.stringify(summary,null,2))
