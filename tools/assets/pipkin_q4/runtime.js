// Loaded in a headless WebGL2 renderer. Use the real loader and pose graph.
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { registerVariantModel, NativeVariantRig } from '../../../src/render/variantRig.ts'
import families from '../../../content/creatures/families.json'
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
r.outputColorSpace=T.SRGBColorSpace
r.toneMapping=T.NeutralToneMapping
r.toneMappingExposure=1
r.shadowMap.enabled=true
r.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene()
const pmrem=new T.PMREMGenerator(r)
scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture
scene.environmentIntensity=.62
scene.background=new T.Color('#f7eee4')
const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:'#e1d5cc',roughness:.92}))
floor.rotation.x=-Math.PI/2
floor.receiveShadow=true
scene.add(floor)
const key=new T.DirectionalLight('#fff9f2',1.72)
key.position.set(-2.05,2.35,2)
key.castShadow=true
key.shadow.bias=-.0004
key.shadow.normalBias=.008
key.shadow.mapSize.set(1024,1024)
Object.assign(key.shadow.camera,{left:-1,right:1,top:1,bottom:-1,near:.3,far:6})
key.shadow.camera.updateProjectionMatrix()
const rim=new T.DirectionalLight('#fff6ff',1.02)
rim.position.set(.55,1.95,-2.30)
scene.add(key,rim,new T.HemisphereLight('#e0efff','#eadfd2',.78))
window.capture=async (id,b64)=>{
 const v=families.families.pipkin.variants[id]
 const data=Uint8Array.fromBase64(b64)
 await registerVariantModel(v,data.buffer)
 const rig=new NativeVariantRig('pipkin',v,{families},{},new T.MeshBasicMaterial({visible:false}))
 await rig.ready
 rig.applyPose({},0)
 scene.add(rig.root)
 if(rig.pickables.length<6 || !rig.pickables.some(m=>m.name.endsWith('_body')&&m.material.map?.colorSpace===T.SRGBColorSpace)) throw Error('Real GLB and sRGB body required')
 const yaw=-29*Math.PI/180, el=6*Math.PI/180
 const dir=new T.Vector3(Math.sin(yaw)*Math.cos(el),Math.sin(el),Math.cos(yaw)*Math.cos(el))
 const cam=new T.OrthographicCamera(-1,1,1,-1,.05,20)
 cam.position.copy(dir).multiplyScalar(4.5)
 cam.lookAt(0,0,0)
 cam.updateMatrixWorld()
 const box=new T.Box3()
 const temp=new T.Vector3()
 const materials=[]
 for(const mesh of rig.pickables){
    const a=mesh.geometry.attributes.position
    for(let j=0;j<a.count;j++)box.expandByPoint(temp.fromBufferAttribute(a,j).applyMatrix4(mesh.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
    const m=mesh.material
    materials.push({mesh:mesh.name,type:m.type,base:m.map?.colorSpace,orm:m.roughnessMap?.colorSpace,ormSize:m.roughnessMap?.image?.width,baseSize:m.map?.image?.width,roughness:m.roughness,coat:m.clearcoat,transmission:m.transmission,attributes:Object.keys(mesh.geometry.attributes)})
 }
 const size=box.getSize(new T.Vector3()), center=box.getCenter(new T.Vector3())
 const images={}
 for(const height of [0,128,96,64]){
    const h=height?height+12:600
    const y=height?size.y*h/height:Math.max(size.x,size.y)*1.17
    const w=height?Math.ceil(size.x*height/size.y)+14:h
    const x=y*w/h
    Object.assign(cam,{left:center.x-x/2,right:center.x+x/2,bottom:center.y-y/2,top:center.y+y/2})
    cam.updateProjectionMatrix()
    r.setSize(w,h,false)
    r.render(scene,cam)
    images[height||'runtime']=r.domElement.toDataURL().split(',')[1]
 }
 // Silhouette and topology evidence. Leave all loaded materials intact.
 if(id!=='PIP-009'){
   const side=Math.max(size.x,size.y)*1.17
   Object.assign(cam,{left:center.x-side/2,right:center.x+side/2,bottom:center.y-side/2,top:center.y+side/2})
   cam.updateProjectionMatrix()
   r.setSize(480,480,false)
   for(const [kind,material] of [['clay',new T.MeshStandardMaterial({color:'#bcb6af',roughness:.87})],['wire',new T.MeshBasicMaterial({color:'#513547',wireframe:true})]]){
      scene.overrideMaterial=material
      floor.visible=false
      r.render(scene,cam)
      images[kind]=r.domElement.toDataURL().split(',')[1]
      scene.overrideMaterial=null
      floor.visible=true
      material.dispose()
   }
 }
 const bounds=rig.solidBounds(new T.Box3())
 scene.remove(rig.root)
 const gl=r.getContext()
 return {images,info:{three:T.REVISION,webgl:gl.getParameter(gl.VERSION),glError:gl.getError(),id,materials,worldHeight:rig.worldHeight,minY:bounds.min.y,projectedHeight:size.y,projectedWidth:size.x}}
}
