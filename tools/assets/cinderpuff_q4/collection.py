"""Cumulative family build. Always load the accepted R02 source afresh."""
import sys, json, math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import revision02 as r
import bpy
from mathutils import Vector
p=r.pilot
source=r.DEST/'CIN-008-q4-r02-source.blend'
def build(i):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bpy.context.view_layer.update()
    uid=f'CIN-{i:03}'
    rev='r03' if i==8 else 'r01'
    slug=['','original-cinderpuff','toastie','sootkin','magmellow','sunflare','blue-ember','obsidian','solstice'][i]
    out=p.FAMILY/f'{uid}-{slug}-q4-{rev}'
    proof=p.PROOF.parent/'collection'/uid
    if '--shots' in sys.argv:
        p.render_asset(out/f'{uid}-q4-{rev}-source.blend',proof)
        return
    for d in (out,proof): d.mkdir(exist_ok=True,parents=True)
    body=bpy.data.objects['CIN-008_body']
    col=body.users_collection[0]
    if i==8:
        r.CREST=()
        lock=r.geometry_lock()
        for key,part,metal,rough,coat,film,colors in [
            ('Champagne Solar Glass','horn',.61,.285,.45,.055,['B87A32','E4AE54','FFDC89','FFF1C9']),
            ('Crescent Solar Pearl','tail',.53,.265,.53,.155,['C98B37','F1B950','FFDA83','F8CDAD','D8B8E8'])]:
            rec=r.RECIPES[key]
            rec.pop('depth')
            rec['film']=film
            rec['blender'].update({'Metallic':metal,'Roughness':rough,'Coat Weight':coat,'Coat Roughness':.16,'Transmission Weight':0,'Thin Film Thickness':290 if part=='horn' else 380})
            objs=[o for o in col.objects if '_'+part in o.name and o.type=='MESH']
            mat=objs[0].data.materials[0]
            for n in list(mat.node_tree.nodes):
                if n.type=='VOLUME_ABSORPTION': mat.node_tree.nodes.remove(n)
            r.configure(mat,key)
            stops=list(zip([0,.38,.73,1] if part=='horn' else [0,.32,.74,.91,1],['#'+c for c in colors]))
            rec['SolarGold']=stops
            for obj in objs:
                r.recolor(obj,stops,(lambda v:(v.z-.39)/.16) if part=='horn' else (lambda v:(v.z-.17)/.29))
        assert lock==r.geometry_lock()
        (proof/'geometry-lock.json').write_text(json.dumps(lock,indent=2))
        (out/'SolarGold.json').write_text(json.dumps(r.RECIPES,indent=2))
    else:
        from anatomy import sculpt
        sculpt(i,uid,col,body,out)
    stem=out/f'{uid}-q4-{rev}'
    blend=Path(str(stem)+'-source.blend')
    glb=Path(str(stem)+'.runtime.glb')
    data=p.save_and_export([o for o in col.objects if o.type=='MESH'],blend,glb)
    if i==8: r.amend_gltf(glb)
    for k in ('blend','glb'): data[k]=Path(data[k]).relative_to(p.ROOT).as_posix()
    assert data['totalTris']<=14000 and data['bounds']['height']<=1
    (proof/'model.json').write_text(json.dumps(data,indent=2))
    if '--render' in sys.argv: p.render_asset(blend,proof)
for idx in sys.argv[sys.argv.index('--')+1:]:
    if idx.isdigit(): build(int(idx))
