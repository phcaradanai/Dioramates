import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import fs from 'node:fs';
await MeshoptDecoder.ready;
const b=fs.readFileSync('public/assets/environment/tree-lab/tree_v3.fidelity.glb'),l=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+l)),v=j.bufferViews[j.accessors[j.meshes[0].primitives[0].attributes.POSITION].bufferView],s=j.nodes[1].scale[0],a=Array(11).fill(0);
const m=v.extensions.EXT_meshopt_compression, raw=Buffer.alloc(v.byteLength);
MeshoptDecoder.decodeGltfBuffer(raw,m.count,m.byteStride,b.subarray(l+28+m.byteOffset,l+28+m.byteOffset+m.byteLength),m.mode,m.filter);
const pts=[]; for(let i=0;i<v.byteLength;i+=v.byteStride){
 const h=Math.floor(-raw.readFloatLE(i+8)*s*10);
 if(h>=0 && h<10)pts.push([raw.readFloatLE(i)*s+j.nodes[1].translation[0],raw.readFloatLE(i+4)*s+j.nodes[1].translation[2]]); if(h>=0&&h<a.length)a[h]=Math.max(a[h],Math.hypot(raw.readFloatLE(i)*s+j.nodes[1].translation[0],raw.readFloatLE(i+4)*s+j.nodes[1].translation[2]));
}
console.log(a);

let x=0,z=0,r=0;for(let i=1;i<=128;i++){let best;r=0;for(const p of pts){let d=(p[0]-x)**2+(p[1]-z)**2;if(d>r){best=p;r=d}}if(i===128)console.log(x,z,Math.sqrt(r));x+=(best[0]-x)/(i+1);z+=(best[1]-z)/(i+1)}
