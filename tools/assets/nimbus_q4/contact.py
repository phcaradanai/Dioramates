"""Verify actual triangle contact, including indirectly attached features."""
import sys,json
from pathlib import Path
import bpy
from mathutils.bvhtree import BVHTree

root=Path(__file__).resolve().parents[3]
family,prefix=('noctule','NOC') if '--noctule' in sys.argv else ('nimbus','NIM')
for report in sorted((root/f'reports/art-production/{family}-q4/collection').glob(prefix+'-*')):
    model=json.loads((report/'model.json').read_text())
    bpy.ops.wm.open_mainfile(filepath=str(root/model['blend']))
    deps=bpy.context.evaluated_depsgraph_get()
    objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
    trees={o.name:BVHTree.FromObject(o,deps) for o in objects}
    assert all(o.matrix_world.is_identity for o in objects)
    graph={k:[] for k in trees}
    for i,a in enumerate(trees):
        for b in list(trees)[i+1:]:
            if trees[a].overlap(trees[b]):
                graph[a].append(b)
                graph[b].append(a)
    seen={report.name+'_body'}
    for _ in trees:
        seen=seen.union(*(graph[k] for k in seen))
    missing=sorted(set(trees)-seen)
    result={'disconnected':missing,'contacts':graph}
    (report/'contact.json').write_text(json.dumps(result,indent=2))
    assert not missing,(report.name,missing)
