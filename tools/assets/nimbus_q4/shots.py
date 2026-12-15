"""Render the exported GLB, including importer interpretation of physical materials."""
import sys, bpy
from mathutils import Vector
from render_cycles import aim,setup_studio
import golden_base as g

def render(glb,report):
    g.clean_scene()
    bpy.ops.import_scene.gltf(filepath=str(glb))
    draft='--draft' in sys.argv
    cam=setup_studio(res=360 if draft else 560,samples=8 if draft else 24)
    scene=bpy.context.scene
    scene.view_settings.exposure=-.67
    bpy.data.objects['_gate_floor'].scale*=10
    views=[('hero',21,10,1.89,(.015,.02,.263)),('front',0,8,1.89,(0,0,.263)),
           ('detail',29,18,1.25,(.083,-.04,.338)),('side',84,12,1.89,(0,.018,.26))]
    if glb.name.startswith('NOC-'):
        views=[('hero',19,9,1.91,(0,0,.295)),('front',0,8,1.91,(0,0,.295)),
               ('detail',32,14,1.32,(.143,-.012,.349)),('side',87,10,1.91,(0,0,.295))]
    for name,yaw,el,dist,target in views[:1] if draft else views:
        aim(cam,yaw,el,dist,Vector(target))
        scene.render.filepath=str(report/(name+'.png'))
        bpy.ops.render.render(write_still=True)
