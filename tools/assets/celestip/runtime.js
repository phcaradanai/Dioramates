// Loaded in a headless WebGL2 renderer. Use the real loader and pose graph.
import * as T from 'three'
import { buildStudioEnvMap } from '../../../src/render/studioEnv.ts'
import { LightRig, sampleTime } from '../../../src/render/lighting.ts'
import { MaterialLibrary, createWorldUniforms } from '../../../src/render/materials.ts'
import palette from '../../../content/palette.json'
import environment from '../../../content/environment.json'
import { registerVariantModel, NativeVariantRig } from '../../../src/render/variantRig.ts'
import families from '../../../content/creatures/families.json'
const r=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"low-power",preserveDrawingBuffer:true})
r.outputColorSpace=T.SRGBColorSpace
r.toneMapping=T.NeutralToneMapping
r.toneMappingExposure=1
r.shadowMap.enabled=true
r.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene()
const content={palette,environment,families}
const lib=new MaterialLibrary(content,createWorldUniforms())
scene.environment=buildStudioEnvMap(r,environment.studio)
const lights=new LightRig()
scene.add(lights.group)
lights.configure(content,new T.Vector3(),2,{enabled:true,mapSize:1024})
const hour=environment.clock.startHour
lights.apply(sampleTime(environment.timeKeys,hour,lib),content,lib,scene,r)
scene.background=new T.Color('#f7eee4')
const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:'#e1d5cc',roughness:.92}))
floor.rotation.x=-Math.PI/2
floor.receiveShadow=true
scene.add(floor)
const rigs=new Map()
window.capture=async (id,b64)=>{
 const v=families.families.pipkin.variants[id]
 const data=Uint8Array.fromBase64(b64)
 await registerVariantModel(v,data.buffer)
 const rig=new NativeVariantRig('pipkin',v,{families},{},new T.MeshBasicMaterial({visible:false}))
 await rig.ready
 rig.applyPose({},0)
 rigs.set(id,rig)
 scene.add(rig.root)
 if(rig.pickables.length<6 || !rig.pickables.some(m=>m.name.endsWith('_body')&&m.material.map?.colorSpace===T.SRGBColorSpace)) throw Error('Real GLB and sRGB body required')
 const images={}
 rig.root.updateMatrixWorld(true)
 const materials=[]
 for(const [view,deg,tilt] of [['runtime',-33,10],['side',-76,12],['turn',22,10],['desktop',-33,28]]){
 const yaw=deg*Math.PI/180, el=tilt*Math.PI/180
 const dir=new T.Vector3(Math.sin(yaw)*Math.cos(el),Math.sin(el),Math.cos(yaw)*Math.cos(el))
 const cam=new T.OrthographicCamera(-1,1,1,-1,.05,20)
 cam.position.copy(dir).multiplyScalar(4.5)
 cam.lookAt(0,0,0)
 cam.updateMatrixWorld()
 const box=new T.Box3()
 const temp=new T.Vector3()
 for(const mesh of rig.pickables){
    const a=mesh.geometry.attributes.position
    for(let j=0;j<a.count;j++)box.expandByPoint(temp.fromBufferAttribute(a,j).applyMatrix4(mesh.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
    const m=mesh.material
    if(view==="runtime"){
      const ranges={}
      for(const key of ['color','color_1']){
        const attr=mesh.geometry.getAttribute(key)
        if(!attr)continue
        const colors=Array.from({length:attr.count},(_,i)=>new T.Color().fromBufferAttribute(attr,i))
        ranges[key]=['r','g','b'].map(k=>[Math.min(...colors.map(c=>c[k])),Math.max(...colors.map(c=>c[k]))])
      }
      materials.push({ranges,program:m.customProgramCacheKey(),mesh:mesh.name,type:m.type,base:m.map?.colorSpace,orm:m.roughnessMap?.colorSpace,ormSize:m.roughnessMap?.image?.width,baseSize:m.map?.image?.width,roughness:m.roughness,coat:m.clearcoat,transmission:m.transmission,attributes:Object.keys(mesh.geometry.attributes)})
    }
 }
 const size=box.getSize(new T.Vector3()), center=box.getCenter(new T.Vector3())
 for(const height of (view==="desktop"?[128,96,64]:[0])){
    const h=height?height+12:600
    const y=height?size.y*h/height:Math.max(size.x,size.y)*1.17
    const w=height?Math.ceil(size.x*height/size.y)+14:h
    const x=y*w/h
    Object.assign(cam,{left:center.x-x/2,right:center.x+x/2,bottom:center.y-y/2,top:center.y+y/2})
    cam.updateProjectionMatrix()
    r.setSize(w,h,false)
    r.render(scene,cam)
    images[height||view]=r.domElement.toDataURL().split(',')[1]
 }
 }
 const bounds=rig.solidBounds(new T.Box3())
 scene.remove(rig.root)
 const gl=r.getContext()
 return {images,info:{three:T.REVISION,webgl:gl.getParameter(gl.VERSION),glError:gl.getError(),id,materials,worldHeight:rig.worldHeight,minY:bounds.min.y,hour,exposure:r.toneMappingExposure,envIntensity:scene.environmentIntensity}}
}

// One shared camera and plane, true relative scale. Snowdrop sets framing.
window.capturePair=()=>{
  const yaw=-33*Math.PI/180, tilt=28*Math.PI/180
  const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw))
  const cam=new T.OrthographicCamera(-1,1,1,-1,.05,20)
  cam.position.set(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt)).multiplyScalar(4.5)
  cam.lookAt(0,0,0)
  cam.updateMatrixWorld()
  const images={}
  const heights=[]
  for(const [id,offset] of [['PIP-006',-.446],['PIP-009',.446]]){
    const rig=rigs.get(id)
    rig.root.position.copy(right).multiplyScalar(offset)
    scene.add(rig.root)
    rig.root.updateMatrixWorld(true)
    const bounds=new T.Box3(), v=new T.Vector3()
    for(const mesh of rig.pickables){
      const attr=mesh.geometry.attributes.position
      for(let i=0;i<attr.count;i++)bounds.expandByPoint(v.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
    }
    heights.push([bounds.min.y,bounds.max.y])
  }
  const cy=(heights[0][0]+heights[0][1])/2
  for(const px of [128,96,64]){
    const scale=(heights[0][1]-heights[0][0])/px
    const h=px+24,w=2.5*px
    Object.assign(cam,{left:-w*scale/2,right:w*scale/2,bottom:cy-h*scale/2,top:cy+h*scale/2})
    cam.updateProjectionMatrix()
    r.setSize(w,h,false)
    r.render(scene,cam)
    images[px]=r.domElement.toDataURL().split(',')[1]
  }
  if(r.getContext().getError())throw Error('Pair render failed')
  return {images,heights}
}
