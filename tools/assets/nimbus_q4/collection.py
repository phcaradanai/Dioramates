"""Nimbus Q4. Reuse Golden Kit, Pearlescent and Cinderpuff shape/export tools."""
from pathlib import Path
import json, math, sys
import bpy,bmesh
from mathutils import Matrix,Vector
here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'cinderpuff_q4')]
import build as p
import golden_base as g
import cloud as c
import numpy as np

root=p.ROOT
roster=json.loads((root/'content/creatures/families.json').read_text())['families']['nimbus']['variants']
kit=g.CUR10_Q4_BLEND

def material(name,rough,coat,metal=0,transmission=0,texture=None):
    m=bpy.data.materials.new(name)
    nt=m.node_tree
    bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    for key,value in [('Roughness',rough),('Coat Weight',coat),('Coat Roughness',.15),('Metallic',metal),('Transmission Weight',transmission)]:
        bs.inputs[key].default_value=value
    if texture:
        node=nt.nodes.new('ShaderNodeTexImage')
        node.image=texture
    else:
        node=nt.nodes.new('ShaderNodeVertexColor')
        node.layer_name='Color'
    nt.links.new(node.outputs['Color'],bs.inputs['Base Color'])
    return m

def build(i,uid,out,report):
    g.clean_scene()
    p.ID=uid
    col=bpy.data.collections.new(uid)
    bpy.context.scene.collection.children.link(col)
    def empty(name,loc,parent=None):
        obj=bpy.data.objects.new(name,None)
        col.objects.link(obj)
        obj.location=loc
        obj.parent=parent
        obj.empty_display_size=.025
        return obj
    parent=empty(uid+'_root',(0,0,0))
    for key,loc in [('head_top',(0,0,.52)),('crown_side',(.15,0,.445)),('face_center',(0,-.265,.25)),('tail_root',(0,.229,.2))]:
        empty('socket_'+key,loc,parent)
    body=c.cloud(uid+'_body',col)
    sky=c.sky[i].split()
    coat=[0,.05,.12,.04,.14,.11,.26,.35,.43][i]
    rough=[0,.69,.55,.73,.57,.61,.46,.42,.4][i]
    bodymat=material(uid+'_CloudVinyl',rough,coat,texture=c.albedo(i,out/'Sky.png'))
    body.data.materials.append(bodymat)
    pads=material(uid+'_Pads',rough,coat)
    for sign,side in [(-1,'l'),(1,'r')]:
        foot=g.build_rounded_foot(uid+'_foot_'+side,(sign*.151,-.058),body,col,pads,
            lambda x,y,z: np.array([list(bytes.fromhex('E8DDF2' if i==8 else sky[1]))]),'#'+sky[2])
        for v in foot.data.vertices:
            v.co.x+=(v.co.x-sign*.151)*.12
            v.co.y+=(v.co.y+.058)*.13
    bvh=g.body_bvh(body)
    ink=g.append_golden_ink_material()
    if i not in (5,7): g.build_smile_tube(uid,bvh,col,ink,.257,.025,.015,.006)
    if i not in (3,6,8):
        for eye in g.append_signature_eyes(uid,body,col,scale=.46,eye_x=.078,eye_z=.273,yaw_deg=-17):
            center=sum((v.co for v in eye.data.vertices),Vector())/len(eye.data.vertices)
            normal=bvh.find_nearest(center)[1]
            for vertex in eye.data.vertices:
                vertex.co=center+Matrix.Rotation(-.32,3,'X')@Matrix.Diagonal((1.1,1,.83))@(vertex.co-center)+normal*.004
    if i in (3,5,6,8):
        for sign,side in [(-1,'l'),(1,'r')]:
            pts=[]
            for t in np.linspace(-1,1,11):
                z=.298+.009*t if i==5 else .273+(.019 if i==3 else -.014)*(1-t*t)
                pts.append(g.project_onto_front(bvh,sign*(.078+.023*t),z,.002))
            g.build_swept_tube(uid+('_brow_' if i==5 else '_eye_')+side,pts,.006,col,ink,n_ring=10)

    trim=material(uid+'_SkySatin',rough*.82,coat+.14)
    def sweep(name,spec,colors,m=trim,res=14):
        return p.swept(name,spec,col,m,['#'+h for h in colors.split()],res)
    def spiral(name,x,y,z,r,colors,back=False):
        spec=[]
        for a in np.linspace(0,math.pi*1.91,10):
            t=a/(math.pi*1.91)
            rad=r*(1-.83*t)
            if back: a=math.pi*1.18-a
            spec.append((x+rad*math.cos(a),y+(-1 if not back else 1)*.053*t,z+rad*math.sin(a),r*((.657-.321*t) if i==8 else (.61-.34*t))))
        return sweep(name,spec,colors,res=12)
    def faceted(name,bm,mat,shade):
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        mesh=bpy.data.meshes.new(uid+'_'+name)
        bm.to_mesh(mesh)
        bm.free()
        ob=bpy.data.objects.new(mesh.name,mesh)
        col.objects.link(ob)
        mesh.materials.append(mat)
        g.add_smart_uv(ob)
        g.paint_vertex_color(ob,shade)
        return ob
    if i==2:
        rain=material(uid+'_RainGlass',.19,.65,0,.19)
        for sign,side in [(-1,'l'),(1,'r')]:
            sweep('drop_'+side,[(sign*.246,-.112,.293,.034),(sign*.268,-.148,.317,.062),
                (sign*.251,-.137,.368,.047),(sign*.205,-.09,.418,.009)],'75A7E4 BFE4FF 92B4EF',rain)
    if i==3:
        spiral('curl',-.005,-.147,.452,.087,'F59B73 FFBD91 FFD7AE')
    if i==4:
        sweep('crest_wind',[(-.127,-.106,.374,.033),(-.098,-.151,.461,.065),(-.025,-.139,.489,.067),(.116,-.088,.484,.047),(.191,-.043,.555,.009)],'7BC6B4 B9EBD5 D7FFF3')
        spiral('tail',.36,.137,.304,.081,'82BFA8 A8E5D1 D7FFEB',True)
    if i==5:
        gold=material(uid+'_Lightning',.36,.35,.16)
        for sign,side in [(-1,'l'),(1,'r')]:
            bm=bmesh.new()
            verts=[bm.verts.new((sign*.143+x,-.152,.42+z)) for x,z in
                [(.018,.117),(-.074,.013),(-.027,.009),(-.043,-.058),(.063,.046),(.012,.049)]]
            face=bm.faces.new(verts)

            ext=bmesh.ops.extrude_face_region(bm,geom=bm.faces[:]+bm.edges[:]+bm.verts[:])
            bmesh.ops.translate(bm,verts=[v for v in ext['geom'] if isinstance(v,bmesh.types.BMVert)],vec=(0,.095,0))
            bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
            bmesh.ops.bevel(bm,geom=[e for e in bm.edges if abs(e.verts[0].co.y-e.verts[1].co.y)<.001],offset=.009,segments=3,affect='EDGES',clamp_overlap=True)
            bmesh.ops.triangulate(bm,faces=bm.faces[:])
            faceted('bolt_'+side,bm,gold,lambda v:p.hex_to_linear('#FFDB69' if v.z<.48 else '#FFF09A'))
    if i==6:
        honey=material(uid+'_Halo',.3,.46,.32)
        arc=[(.18*math.cos(a),.125*math.sin(a)-.006,.46+.068*math.sin(a),.058) for a in np.linspace(-.59,math.pi+.56,10)]
        sweep('halo',arc,'EDAC53 FFE7A5 FFCA72',honey,16)
    if i==7:
        for j,colors in enumerate(['FF7DA6 FFA3BE FFCCD3','FFAF47 FFE28C FFF1CA','7AC1C4 98E2C1 C9F4E2']):
            sweep('tail_'+str(j),[(.169,.076+j*.02,.255,.037),(.193+.031*j,.149,.358-.041*j,.073),
                (.267+.045*j,.189-.032*j,.412-.055*j,.088-.012*j),
                (.309+.041*j,.204-.044*j,.397-.06*j,.068-.009*j),
                (.33+.026*j,.214-.071*j,.357-.061*j,.048-.008*j)],colors)
    optics={}
    if i in (7,8):
        for surface,film,nm in [(bodymat,.24 if i==8 else .15,345),(trim,.46 if i==8 else .24,410)]:
            bs=next(n for n in surface.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            settings={'Thin Film Thickness':nm,'Thin Film IOR':1.43}
            for key,value in settings.items(): bs.inputs[key].default_value=value
            optics[surface.name]={'film':film,'blender':settings}
    if i==8:
        spiral('crest',0,-.15,.449,.096,'E7B5FD 9CDEFF F6CBFF')
        sweep('tail',[(.175,.08,.192,.04),(.265,.171,.197,.056),(.325,.216,.28,.061),(.364,.218,.328,.051),(.407,.201,.338,.029),(.435,.181,.328,.009)],'9FCDFD DFC3FF FFBFDC')
        with bpy.data.libraries.load(str(kit),link=False) as (src,dst):
            dst.materials=['Mat_CUR-010-Q4_Crystal']
        gem=dst.materials[0]
        assert gem
        nt=gem.node_tree
        sh=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
        pigment=nt.nodes.new('ShaderNodeVertexColor')
        pigment.layer_name='Color'
        nt.links.new(pigment.outputs['Color'],sh.inputs['Base Color'])
        for key,value in [('Transmission Weight',.56),('Coat Weight',.83),('Roughness',.105),('Metallic',0)]:
            sh.inputs[key].default_value=value
        for sign,side in [(-1,'l'),(1,'r')]:
            bm=bmesh.new()
            bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1)
            for v in bm.verts:
                x,y,z=v.co
                v.co=(sign*(.208+.014*z)+x*.061,-.093+y*.065,.407+.068*z)
            bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.004,segments=2,affect='EDGES')
            bmesh.ops.triangulate(bm,faces=bm.faces[:])
            faceted('crystal_'+side,bm,gem,lambda v:p.hex_to_linear('#D5FAFF' if v.z<.38 else '#E6D0FF' if v.x*sign>.216 else '#F4E6FF'))
    parts=[o for o in col.objects if o.type=='MESH']
    for o in parts: o.parent=parent
    data=g.save_and_export(parts,out/(uid+'-q4-r01-source.blend'),out/(uid+'-q4-r01.runtime.glb'))
    if optics:
        from revision02 import amend_gltf
        amend_gltf(Path(data['glb']),optics)
    for k in ('glb','blend'): data[k]=Path(data[k]).relative_to(root).as_posix()
    (report/'model.json').write_text(json.dumps(data,indent=2))
    assert data['totalTris']<=14000

if __name__=="__main__":
    for arg in sys.argv[sys.argv.index('--')+1:]:
        if not arg.isdigit(): continue
        i=int(arg)
        uid=f'NIM-{i:03}'
        report=root/'reports/art-production/nimbus-q4/collection'/uid
        out=root/'assets/creature/variants/nimbus'/f"{uid}-{roster[uid]['slug']}-q4-r01"
        for d in (report,out): d.mkdir(exist_ok=True,parents=True)
        if '--shots' not in sys.argv: build(i,uid,out,report)
        if '--render' in sys.argv or '--shots' in sys.argv:
            from shots import render
            render(out/(uid+'-q4-r01.runtime.glb'),report)
