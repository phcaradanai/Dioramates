"""Q4 Noctule family, built with the established native-variant export path."""
from pathlib import Path
import sys,json,math
import bpy
import numpy as np
from mathutils import Matrix,Vector

here=Path(__file__).resolve().parent
sys.path[:0]=[str(here),str(here.parent/'nimbus_q4')]
from collection import material,root,p,g
from revision02 import amend_gltf
from night import surface,paint,colors
from shots import render

roster=json.loads((root/'content/creatures/families.json').read_text())['families']['noctule']['variants']

def build(uid,i,out,report):
    g.clean_scene()
    p.ID=uid
    col=bpy.data.collections.new(uid)
    bpy.context.scene.collection.children.link(col)
    def empty(name,loc,parent=None):
        obj=bpy.data.objects.new(name,None)
        col.objects.link(obj)
        obj.location=loc
        obj.parent=parent
        obj.empty_display_size=.02
        return obj
    parent=empty(uid+'_root',(0,0,0))
    for key,loc in [('head_top',(0,0,.477)),('face_center',(0,-.212,.28)),('tail_root',(0,.206,.18))]:
        empty('socket_'+key,loc,parent)
    rough=[0,.61,.64,.65,.72,.49,.41,.39,.39][i]
    coat=[0,.08,.08,.07,.06,.18,.28,.29,.38][i]
    optics={}
    def finish(m,factor,nm):
        bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        settings={'Thin Film Thickness':nm,'Thin Film IOR':1.43}
        for k,val in settings.items(): bs.inputs[k].default_value=val
        optics[m.name]={'film':factor,'blender':settings}
    def textile(part):
        wing=part in ('wing','upper','lower')
        m=material(uid+'_'+part,rough,coat,texture=paint(i,part,out/(part+'.png')))
        if i in (7,8) and part=='body':
            # Low violet floor for the dark shell under the existing midnight key.
            bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            bs.inputs['Emission Color'].default_value=(.014,.010,.025,1)
            bs.inputs['Emission Strength'].default_value=1
        if i==8:
            if wing:
                bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
                for k,v in [('Transmission Weight',.13),('Coat Weight',.65),('Roughness',.25)]:
                    bs.inputs[k].default_value=v
            finish(m,.48 if wing else .16,410 if wing else 345)
        if i==6: finish(m,.17,350)
        return m
    body=surface(col,uid,'body',i,textile('body'))
    ear=textile('ear')
    wings={k:textile(k) for k in (['upper','lower'] if i in (4,8) else ['wing'])}
    pads=material(uid+'_Pads',rough,coat)
    top,base,feet,*_=colors[i].split()
    trim=material(uid+'_Satin',.43,.21)
    def tube(name,spec,shades,m=trim,rings=12):
        return p.swept(name,spec,col,m,['#'+s for s in shades.split()],rings)
    for sign,side in [(-1,'l'),(1,'r')]:
        empty('socket_ear_'+side,(sign*.138,-.066,.451),parent)
        empty('socket_wing_'+side,(sign*.224,.016,.295),parent)
        if i==2 and sign==1: surface(col,uid,'fold',i,textile('fold'),sign)
        else: surface(col,uid,'ear',i,ear,sign)
        for part,m in wings.items(): surface(col,uid,part,i,m,sign)
        for fb,y in [('f',-.119),('b',.119)]:
            foot=g.build_rounded_foot(uid+'_foot_'+fb+side,(sign*.141,y),body,col,pads,
                lambda x,y,z: np.array([list(bytes.fromhex(base))]),'#'+feet)
            for v in foot.data.vertices: v.co.z*=.92
        if i==4:
            tube('antenna_'+side,[(sign*.042,-.074,.447,.019),(sign*.05,-.085,.505,.016),
                (sign*.068,-.1,.534,.017),(sign*.075,-.107,.55,.036),(sign*.078,-.11,.571,.043),(sign*.08,-.112,.595,.032),(sign*.081,-.113,.609,.012)],
                'AC7553 CB9559 FFE39D',rings=16)
        if i==8:
            jewel=material(uid+'_Amethyst',.215,.73,0,.16) if sign==-1 else jewel
            if sign==-1: finish(jewel,.51,390)
            tube('horn_'+side,[(sign*.099,-.119,.432,.036),(sign*.106,-.133,.47,.054),
                 (sign*.107,-.126,.515,.04),(sign*.097,-.111,.554,.01)],'9563C4 E6AEFF FAE4FF',jewel,16)
    if i==3:
        tube('tail',[(.15,.15,.181,.027),(.208,.206,.163,.042),(.235,.229,.155,.032)],'C99769 EDB486 DAA476')
    if i in (5,6):
        shade='8B4867 BA728C D58BA2' if i==5 else '8574CC B595EE DFC6FF'
        tube('tail',[(.158,.148,.144,.025),(.216,.18,.126,.027),(.275,.191,.125,.028),(.31,.186,.164,.033),
            (.294,.17,.216,.031),(.25,.158,.22,.026),(.239,.148,.188,.014)],shade)
    if i==7:
        gold=material(uid+'_LunarGold',.29,.45,.51)
        tube('tail',[(.147,.155,.134,.027),(.216,.197,.108,.034),(.266,.209,.107,.04),
             (.308,.21,.139,.029),(.31,.211,.193,.008)],'AD7235 F5C76E FFF4C7',gold,16)
    if i==8:
        tube('tail',[(.149,.158,.174,.021),(.228,.183,.127,.018),(.358,.195,.116,.015)],'413852 5C4E81 775198')
        tube('tail_gem',[(.36,.196,.082,.022),(.361,.195,.112,.039),(.36,.195,.144,.024),(.357,.193,.174,.005)],
             '8352BE D792FF F0CCFF',jewel,10)
    bvh=g.body_bvh(body)
    ink=g.append_golden_ink_material()
    if i>=5:
        sh=next(n for n in ink.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        sh.inputs['Base Color'].default_value=(*p.hex_to_linear('#24182F'),1)
        sh.inputs['Roughness'].default_value=.52
    if i in (1,2,4,7): g.build_smile_tube(uid,bvh,col,ink,.288,.025,.014,.006)
    if i in (3,4,7):
        for sign,side in [(-1,'l'),(1,'r')]:
            pts=[g.project_onto_front(bvh,sign*(.084+.023*t),.304+(.015 if i==3 else -.014)*(1-t*t),.001) for t in np.linspace(-1,1,11)]
            g.build_swept_tube(uid+'_eye_'+side,pts,.006,col,ink,n_ring=10)
    else:
        for eye in g.append_signature_eyes(uid,body,col,scale=.48,eye_x=.084,eye_z=.303,yaw_deg=-3):
            center=sum((v.co for v in eye.data.vertices),Vector())/len(eye.data.vertices)
            normal=bvh.find_nearest(center)[1]
            for vertex in eye.data.vertices:
                vertex.co=center+Matrix.Diagonal((1.05,1,.91))@(vertex.co-center)+normal*.004
            if i==8:
                color='#FFE097' if center.x<0 else '#A7DFFF'
                eye.data.materials[0]=material(uid+'_Eye'+eye.name[-1],.25,.62)
                g.paint_vertex_color(eye,lambda v:p.hex_to_linear(color))
    parts=[o for o in col.objects if o.type=='MESH']
    for obj in parts: obj.parent=parent
    glb=out/(uid+'-q4-r01.runtime.glb')
    data=g.save_and_export(parts,out/(uid+'-q4-r01-source.blend'),glb)
    if optics: amend_gltf(glb,optics)
    for k in ('glb','blend'): data[k]=Path(data[k]).relative_to(root).as_posix()
    (report/'model.json').write_text(json.dumps(data,indent=2))
    assert data['totalTris']<=14000, data['totalTris']

for arg in sys.argv[sys.argv.index('--')+1:]:
    if not arg.isdigit(): continue
    i=int(arg)
    uid=f'NOC-{i:03}'
    report=root/'reports/art-production/noctule-q4/collection'/uid
    out=root/'assets/creature/variants/noctule'/f"{uid}-{roster[uid]['slug']}-q4-r01"
    for d in (report,out): d.mkdir(exist_ok=True,parents=True)
    if '--shots' not in sys.argv: build(uid,i,out,report)
    if '--render' in sys.argv or '--shots' in sys.argv:
        render(out/(uid+'-q4-r01.runtime.glb'),report)
