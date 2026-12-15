"""Single-candidate edit. Read the frozen asset, never save back into its directory."""
import sys,math,json,hashlib,shutil,runpy
from math import sin,cos,pi,radians,sqrt
from pathlib import Path
import bpy as B,bmesh
from mathutils import Vector as V
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from refine_pip009_celestip_q4 import mesh_topology_hash,hex_to_rgb01,srgb_to_linear_rgb,sha256_file,PIP_Q4_BLEND,export_uv_lookup_npz
from render_pip009_q4_gate import setup_gem_studio,aim
D=B.data
args=sys.argv[sys.argv.index('--')+1:]
i=int(args[0])
assert 0<=i<=8
if i and b'"modelFreeze"' in (Path(__file__).resolve().parents[3]/'reports/art-production/pipkin-q4-approval-registry.json').read_bytes():
    raise RuntimeError('Pipkin Q4 is frozen. Author a separate revision.')
assert sha256_file(PIP_Q4_BLEND)=='d4157c9de19f827bd4c7d9791413c989f50d30e052c927f8d6cf60f5a3f9d369'
B.ops.wm.open_mainfile(filepath=str(PIP_Q4_BLEND))
body=D.objects['PIP-009_body']
if not i:
    export_uv_lookup_npz(body,Path('tmp/pipkin_q4.npz'))
    print('@@JSON@@{"lookup":true}')
    sys.exit(0)
key=f'PIP-{i:03}'
v=json.loads(Path('content/creatures/families.json').read_text())['families']['pipkin']['variants'][key]
out=Path('assets/creature/variants/pipkin',key+'-'+v['slug']+'-q4').resolve()
out.mkdir(exist_ok=True)
proof=Path('reports/art-production/pipkin-q4-candidates',key).resolve()
proof.mkdir(exist_ok=True,parents=True)
root=D.objects['PIP-009_root']
feet=[D.objects['PIP-009_foot_'+s] for s in 'lr']
ink=D.materials['Mat_CUR-010-Q2_Ink']
vinyl=feet[0].active_material
mouth=D.objects['PIP-009_mouth']
eyes=[D.objects['CUR-010-Q2_eye_'+s] for s in 'lr']
def centroid(o):return sum((o.matrix_world@v.co for v in o.data.vertices),V())/len(o.data.vertices)
def surf(x,z):
    ok,pt,*_=body.ray_cast(V((x,-1,z)),V((0,1,0)))
    assert ok,(x,z)
    return pt.y
def sig(o):
    return [mesh_topology_hash(o.data),hashlib.sha256(str([tuple(v.co) for v in o.data.vertices]).encode()).hexdigest()]
initial={o.name:sig(o) for o in [body,*feet,*eyes,mouth]}
sockets={o.name:list(o.location) for o in D.objects if o.name.startswith('socket_')}
for o in list(D.objects):
    if o.name.startswith('PIP-009-Q4_') and not (i==6 and '_ear_' in o.name):D.objects.remove(o,do_unlink=True)
if i in (3,6,8):
    for o in eyes:D.objects.remove(o,do_unlink=True)
else:
    for o in eyes:
        p=centroid(o)
        # Rigid placement only, preserve every vertex and UV.
        x=math.copysign(.115,p.x)
        o.location+=V((x,surf(x,.292)+.007,.292))-p
    eye_file=Path('assets/creature/reusable-standards/T_SignatureEye_Standard.png').resolve()
    assert sha256_file(eye_file)=='a932305223c66d67033a35381d1694c9e33f0f50acde4207b932ea051ff96262'
    for n in eyes[0].active_material.node_tree.nodes:
        if n.type=='TEX_IMAGE':
            n.image=D.images.load(str(eye_file))
            n.image.colorspace_settings.name='sRGB'
            n.image.pack()
mouth.location+=V((0,surf(0,.268)-.001,.268))-centroid(mouth)
tex=Path(f'assets/creature/materials/textures/pipkin/pip{i:03}-q4/T_Pipkin_{key}-Q4_BaseColor.png').resolve()
for n in body.active_material.node_tree.nodes:
    if n.type=='TEX_IMAGE' and 'BaseColor' in n.image.name:
        n.image=D.images.load(str(tex))
        n.image.colorspace_settings.name='sRGB'
        n.image.pack()
    elif n.type=='TEX_IMAGE':
        assert n.image.colorspace_settings.name=='Non-Color' and n.image.packed_file
        n.image.filepath=str(Path('assets/creature/materials/textures/pipkin/pip009-q4',n.image.name).resolve())
def rgb(c):return V(srgb_to_linear_rgb(hex_to_rgb01(c))) if isinstance(c,str) else V(c)
def mix(c,d,t):return rgb(c).lerp(rgb(d),max(0,min(1,t)))
def paint(o,fn):
    m=o.data
    col=m.color_attributes.get('Color') or m.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='CORNER')
    for l in m.loops:col.data[l.index].color=(*rgb(fn(l.vertex_index,m.vertices[l.vertex_index].co)),1)
def paws(low,high):
    for o in feet:paint(o,lambda j,p:mix(low,high,p.z*10))
def finish(name,rough,coat,trans=0):
    m=vinyl.copy()
    m.name='Mat_'+key+'_'+name
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    for k,val in [('Roughness',rough),('Coat Weight',coat),('Coat Roughness',.08),('Transmission Weight',trans),('Sheen Weight',.03)]:
        b.inputs[k].default_value=val
    return m
def mapped(o):
    m=vinyl.copy()
    m.name='Mat_'+key+'_EarPaint'
    tree=m.node_tree
    b=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    im=tree.nodes.new('ShaderNodeTexImage')
    im.image=D.images.load(str(tex.with_name('Ear.png')),check_existing=True)
    im.image.colorspace_settings.name='sRGB'
    im.image.pack()
    tree.links.new(im.outputs['Color'],b.inputs['Base Color'])
    o.data.materials[0]=m
def mesh(name,rows,col,material):
    # Rows have one pole at either end. Keep the UV discontinuity on the rear.
    n=len(rows[1]);h=len(rows)-1
    pts=[];uvs=[];faces=[];indices=[]
    for k,row in enumerate(rows):
        indices.append(list(range(len(pts),len(pts)+len(row))))
        pts.extend(row)
    for k in range(h):
        for j in range(n):
            f=[];uv=[]
            for r,a in [(k,j),(k,j+1),(k+1,j+1),(k+1,j)]:
                idx=indices[r][a%len(indices[r])]
                if idx not in f:
                    f.append(idx);uv.append((.01+.98*((j+.5 if r in (0,h) else a)/n),.01+.98*r/h))
            faces.append(f);uvs.extend(uv)
    m=D.meshes.new(key+'_'+name)
    m.from_pydata(pts,[],faces)
    uv=m.uv_layers.new()
    for l,t in zip(uv.data,uvs):l.uv=t
    bm=bmesh.new();bm.from_mesh(m)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    for f in bm.faces:f.smooth=True
    bm.to_mesh(m);bm.free()
    o=D.objects.new(m.name,m);body.users_collection[0].objects.link(o);o.parent=root
    m.materials.append(material)
    if material!=ink:paint(o,lambda j,p:col[j])
    return o
def loft(name,knots,c,n=20,sub=2,mat=vinyl,axis=(0,1,0),warp=None):
    # millimetres, centreline & two section radii, Catmull-Rom interpolation.
    K=[V(p[:3]) for p in knots]
    def eval_at(a):
        k=min(int(a),len(K)-2);t=a-k
        def spline(P):
            p,q,r,s=P[max(0,k-1)],P[k],P[k+1],P[min(len(K)-1,k+2)]
            return q+((r-p)+((2*p-5*q+4*r-s)+(3*(q-r)+s-p)*t)*t)*(.5*t)
        return spline(K),spline([p[3] for p in knots]),spline([p[4] for p in knots])
    rows=[];cols=[];h=(len(K)-1)*sub;Y=V(axis).normalized()
    for k in range(h+1):
        a=k/sub;t=k/h
        P,w,d=eval_at(a)
        T=(eval_at(min(a+.01,len(K)-1))[0]-eval_at(max(0,a-.01))[0]).normalized()
        X=Y.cross(T).normalized();Y=T.cross(X).normalized()
        row=[]
        for j in range(1 if k in (0,h) else n):
            theta=2*pi*j/n
            u,v=sin(theta),cos(theta)
            p=P+X*(w*u)+Y*(d*v)
            if warp:p=warp(p,t,u,v,Y)
            row.append(p*.001)
            cols.append(c(t,u,v,p) if callable(c) else c)
        rows.append(row)
    return mesh(name,rows,cols,mat)
def lobe(name,start,end,w,d,c,axis=(0,1,0),mat=vinyl,n=16,skew=0):
    A,Z=V(start),V(end)
    pts=[]
    for j in range(13):
        t=(1-cos(pi*j/12))/2;r=sin(pi*j/12)*(1+skew*(t-.5))
        pts.append((*A.lerp(Z,t),w*r,d*r))
    return loft(name,pts,c,n,1,mat,axis)
def stroke(name,points,r,c=None):
    pts=[V(p) for p in points]
    caps=[]
    for A,Z in [(pts[0],pts[1]),(pts[-1],pts[-2])]:
        caps.append([(*(A+(A-Z).normalized()*(r*cos(a))),r*sin(a),r*sin(a)) for a in (0,pi/6,pi/3)])
    return loft(name,caps[0]+[(*p,r,r) for p in pts]+caps[1][::-1],c,10,1,ink if c==None else vinyl)
def lids(smiling=False):
    for s in [-1,1]:
        line=[]
        for k in range(15):
            t=k/7-1;x=s*(.114+t*.035);z=.292+(.025 if smiling else -.02)*(.54-t*t)+s*0
            line.append((1000*x,1000*surf(x,z)-1,1000*z))
        stroke('lid_'+str(s),line,7.7)
runpy.run_path(str(HERE/(v['slug']+'.py')),init_globals=globals())
B.context.view_layer.update()
inherited={o.name:sig(o) for o in D.objects if o.name in initial}
assert all(initial[k]==s for k,s in inherited.items())
for o in list(D.objects):
    o.name=o.name.replace('PIP-009',key)
    if o.type=='MESH':
        o.data.name=o.name
        o.active_material.name=o.active_material.name.replace('PIP-009',key)
    o.select_set(False)
root['approval']='provisional'
B.ops.outliner.orphans_purge(do_recursive=True)
B.context.preferences.filepaths.save_version=0
blend=out/(key+'-q4-source.blend')
glb=blend.with_suffix('.glb')
B.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
# The Q4 Hue/Saturation -> Mix node chain produces a white COLOR_0 and
# moves actual pigment to COLOR_1. The runtime applies the optical settings.
# Wire pigment directly on the in-memory export copy AFTER saving the source.
if i==6:
    nt=D.materials['Mat_PIP-006-Q4_Crystal'].node_tree
    color=next(n for n in nt.nodes if n.type=='VERTEX_COLOR')
    shader=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    import colorsys
    hue=next(n for n in nt.nodes if n.type=='HUE_SAT')
    mixing=next(n for n in nt.nodes if n.type=='MIX')
    for ob in D.objects:
        if ob.type!='MESH' or ob.active_material.node_tree!=nt:continue
        for entry in ob.data.color_attributes['Color'].data:
            h,s,val=colorsys.rgb_to_hsv(*entry.color[:3])
            tint=colorsys.hsv_to_rgb(h,s*hue.inputs['Saturation'].default_value,val*hue.inputs['Value'].default_value)
            tint=mix(tint,mixing.inputs[7].default_value[:3],mixing.inputs[0].default_value)
            entry.color=(*(max(0,min(1,k)) for k in tint),1)
    nt.links.new(color.outputs['Color'],shader.inputs['Base Color'])
assert B.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_apply=True,export_texcoords=True,export_normals=True,export_attributes=True,export_materials='EXPORT')=={'FINISHED'}
shutil.copyfile(glb,Path('public')/v['glb'])
height=max((o.matrix_world@v.co).z for o in D.objects if o.type=='MESH' for v in o.data.vertices)
assert height<=.96
(proof/'inheritance.json').write_text(json.dumps(dict(status='provisional',base=sha256_file(PIP_Q4_BLEND),topologyUvAndLocalPositionMatches=inherited,sockets=sockets,height=height,packed=[n.name for n in D.images if n.packed_file],glb=sha256_file(glb)),indent=2))
if 'skip' not in args:
    sc=B.context.scene
    cam=setup_gem_studio(512,40 if i==6 else 12)
    D.objects['_gate_floor'].scale=(30,30,1)
    floor=next(n for n in D.objects['_gate_floor'].active_material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    floor.inputs['Emission Color'].default_value=(1,.93,.85,1)
    floor.inputs['Emission Strength'].default_value=.34
    sc.view_settings.exposure=-.74
    sc.cycles.max_bounces=8
    sc.render.threads_mode='FIXED';sc.render.threads=10
    target=V((-.056 if i in (4,5,6,7,8) else -.012,.015,height*.48))
    dist=max(1.99 if i in (4,5,6,7,8) else 1.85,2.2*height)
    shots=[('three-quarter',-29,6,dist,target,600),('front',0,5,dist,V((0,0,height*.48)),448),('detail',-10,6,1.18,V((0,-.19,.282)),432),('reverse',-132,13,dist,target,400)]
    if 'draft' in args:
        shots=shots[:1];sc.cycles.samples=10 if i==6 else 4
    for name,yaw,el,dist,target,size in shots:
        aim(cam,yaw,el,4.5,target)
        cam.data.type='ORTHO'
        cam.data.ortho_scale=dist*.50
        sc.render.resolution_x=sc.render.resolution_y=size
        sc.render.filepath=str(proof/(name+'.png'))
        B.ops.render.render(write_still=True)
print('@@JSON@@'+json.dumps(dict(key=key,height=height)))
