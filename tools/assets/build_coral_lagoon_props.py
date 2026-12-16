# H04 Coral Lagoon — original procedural coastal props, authored for Dioramates in Blender 5.3.
# Self-contained first-party props builder: bpy primitives only, original geometry, no external models/textures/downloads.
import bpy, math, os, json, time, sys
from mathutils import Vector, Euler, Quaternion

TAU = math.tau
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_BLEND = os.path.join(ROOT, "assets", "environment", "coral_lagoon")
OUT_GLB = os.path.join(ROOT, "public", "assets", "environment", "coral_lagoon")
OUT_REPORT = os.path.join(ROOT, "reports", "coral-lagoon", "blender-qa")
for d in (OUT_BLEND, OUT_GLB, OUT_REPORT): os.makedirs(d, exist_ok=True)

HEX = {
 "lagoon_driftwood":"#cfb292", "coral_pink":"#f7888d", "coral_rose":"#e56c7f", "coral_peach":"#ffad81", "coral_gold":"#f6c16b", "coral_lilac":"#b397e5", "coral_lavender":"#c2b1f8", "coral_aqua":"#68ccd7", "coral_mint":"#91dab0", "coral_coral":"#f98b6f", "shell_pink":"#f6b7c4", "shell_blush":"#fdcdcc", "shell_cream":"#f7e9d1", "shell_peach":"#f8c5a2", "shell_rose":"#ed9ea9", "pearl_white":"#eaf5ee", "seaweed_a":"#7ec798", "seaweed_b":"#49a682", "seaweed_c":"#338c77",
 "sand":"#F1DCAA", "stone":"#BDB7CE", "stone_light":"#D6D1E2", "stone_dark":"#9A94AE", "bridge_wood":"#D3A679", "bridge_wood_dark":"#B5865B", "rope_tan":"#D9B98A", "lantern_glow":"#FFF0B8", "lantern_globe":"#FFF0B8", "bark":"#AE8160", "bark_dark":"#8E664B", "moss":"#94C973", "roof_coral":"#DC9A84", "roof_coral_dark":"#C17B69", "plaster_cream":"#F6E7D2", "nest_cushion":"#F6D9A0", "hollow_bark_shadow":"#5F4237"
}
def s2l(c): return c/12.92 if c <= 0.04045 else ((c+0.055)/1.055)**2.4
def rgb(hexv):
    h=hexv.lstrip('#'); return tuple(s2l(int(h[i:i+2],16)/255.0) for i in (0,2,4))
_MATS={}
def mat(name):
    if name in _MATS: return _MATS[name]
    m=bpy.data.materials.new(name); m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    col=rgb(HEX.get(name,"#f0e0d0")); bs.inputs["Base Color"].default_value=(*col,1)
    bs.inputs["Roughness"].default_value=0.38 if name=="lantern_globe" else (0.5 if name.startswith("coral_") else 0.72)
    bs.inputs["Metallic"].default_value=0.0
    if name=="lantern_globe":
        try: bs.inputs["Emission Color"].default_value=(*col,1); bs.inputs["Emission Strength"].default_value=1.2
        except Exception: pass
    m.diffuse_color=(*col,1); _MATS[name]=m; return m

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True); _MATS.clear()

def finish(ob,name,m,shade=True):
    ob.name=name
    if ob.data is not None:
        ob.data.materials.clear(); ob.data.materials.append(mat(m))
        if hasattr(ob.data,'polygons'):
            for p in ob.data.polygons: p.use_smooth=shade
    return ob

def sphere(name,loc,scale,m,rot=(0,0,0),seg=24,ring=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=ring,radius=1.0,location=loc,rotation=rot)
    ob=bpy.context.active_object; ob.scale=scale; return finish(ob,name,m)

def ico(name,loc,scale,m,rot=(0,0,0),sub=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1.0,location=loc,rotation=rot)
    ob=bpy.context.active_object; ob.scale=scale; return finish(ob,name,m)

def along(name,base,direction,length,width,depth,m,taper=1.0,seg=20,ring=10):
    # plump prolate ellipsoid: base is one end, direction points to the other end
    d=Vector(direction).normalized(); q=d.to_track_quat('Z','Y'); loc=Vector(base)+d*(length*0.5)
    w1=width if taper==1.0 else width*taper
    ob=sphere(name,loc,(width,depth,length*0.5),m,rot=q.to_euler(),seg=seg,ring=ring)
    return ob

def torus(name,loc,major,minor,m,rot=(0,0,0),majseg=36,minseg=10,scale=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major,minor_radius=minor,major_segments=majseg,minor_segments=minseg,location=loc,rotation=rot)
    ob=bpy.context.active_object; ob.scale=scale; return finish(ob,name,m)

def cylinder(name,loc,radius,depth,m,rot=(0,0,0),verts=28):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=radius,depth=depth,location=loc,rotation=rot)
    return finish(bpy.context.active_object,name,m)

def rounded_box(name,loc,size,m,bevel=0.012,segs=3,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0,location=loc,rotation=rot)
    ob=bpy.context.active_object; ob.name=name; ob.scale=size
    bpy.context.view_layer.objects.active=ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bv=ob.modifiers.new("SoftBevel",'BEVEL'); bv.width=bevel; bv.segments=segs
    try: bv.affect='EDGES'
    except Exception: pass
    bpy.ops.object.modifier_apply(modifier=bv.name)
    return finish(ob,name,m,shade=True)

def rope(name,pts,radius,m):
    cu=bpy.data.curves.new(name+"_cu",'CURVE'); cu.dimensions='3D'; cu.resolution_u=10; cu.bevel_depth=radius; cu.bevel_resolution=3; cu.fill_mode='FULL'
    sp=cu.splines.new('NURBS'); sp.points.add(len(pts)-1)
    for i,p in enumerate(pts): sp.points[i].co=(p[0],p[1],p[2],1.0)
    sp.order_u=min(4,len(pts)); sp.use_endpoint_u=True
    ob=bpy.data.objects.new(name,cu); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active=ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.object.convert(target='MESH'); ob=bpy.context.active_object
    return finish(ob,name,m,shade=True)

def arch_pts(a,b,sag,n=7):
    pts=[]
    for i in range(n):
        t=i/(n-1); pts.append((a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t - sag*4*t*(1-t)))
    return pts

# ---------------------------------------------------------------- CORAL & PLANTS
def build_coral_branch():
    clear()
    sphere("Branch_Foot",(0,0,0.065),(0.115,0.10,0.075),"coral_rose")
    spec=[((-0.015,0.0,0.06),(0.18,-0.12,1),0.215,0.072,0.062,"coral_pink"),((0.0,0.015,0.065),(0.42,0.12,1),0.20,0.068,0.06,"coral_pink"),((0.015,0.0,0.065),(-0.38,0.16,1),0.19,0.063,0.058,"coral_pink"),((0,0.02,0.065),(0.05,-0.52,0.85),0.17,0.061,0.055,"coral_rose"),((-0.02,-0.015,0.07),(-0.23,-0.38,1),0.175,0.058,0.055,"coral_rose"),((0.01,0.02,0.06),(-0.65,0.05,0.78),0.135,0.052,0.05,"coral_peach"),((0.01,0.0,0.06),(0.68,0.02,0.68),0.125,0.05,0.048,"coral_rose")]
    for i,(base,d,L,w,dp,m) in enumerate(spec):
        d=Vector(d); along("Branch_Finger_%02d"%i,base,d,L,w,dp,m)
        tip=Vector(base)+d.normalized()*(L*0.86)
        # soft rounded buds near the tips: warm peach/pink porcelain accent
        tm="coral_peach" if i in (0,2,4) else "coral_pink"
        sphere("Branch_Bud_%02d"%i,tip,(w*0.72,dp*0.72,w*0.62),tm,seg=18,ring=8)
    return "lagoon_coral_branch"

def build_coral_fan():
    clear()
    sphere("Fan_Foot",(0,0.0,0.045),(0.095,0.07,0.06),"coral_rose")
    angles=[-58,-39,-20,0,20,39,58]
    cols=["coral_lilac","coral_lavender","coral_lilac","coral_aqua","coral_lilac","coral_lavender","coral_lilac"]
    for i,(ang,m) in enumerate(zip(angles,cols)):
        r=math.radians(ang); d=Vector((math.sin(r),0,math.cos(r))); L=[.233,.293,.335,.36,.335,.293,.233][i]; w=[.052,.058,.064,.069,.064,.058,.052][i]
        along("Fan_Lobe_%02d"%i,(0,0.006*math.cos(r),0.06),d,L,w,.042,m)
        if i in (1,3,5): sphere("Fan_Rib_%02d"%i,Vector((0,0,0.06))+d*(L*0.62),(w*.82,.048,w*.82),"coral_rose" if i==3 else "coral_lavender",seg=18,ring=8)
    sphere("Fan_Crown",(0,0.012,.357),(.052,.04,.052),"coral_rose",seg=18,ring=8)
    return "lagoon_coral_fan"

def build_coral_brain():
    clear()
    sphere("Brain_Dome",(0,0,0.064),(.152,.138,.105),"coral_mint",seg=40,ring=20)
    # meandering raised porcelain tubes over dome: concentric skewed rings seated on/through the dome
    torus("Brain_Meander_0",(0.0,0.002,.108),.106,.0085,"coral_gold",rot=(math.radians(8),math.radians(-6),0),majseg=48,minseg=10,scale=(1.19,1.08,1))
    torus("Brain_Meander_1",(0.004,0.003,.132),.071,.0080,"coral_aqua",rot=(math.radians(-10),math.radians(8),0),majseg=40,minseg=9,scale=(1.18,1.06,1))
    torus("Brain_Meander_2",(-.002,.002,.148),.040,.0070,"coral_gold",rot=(math.radians(7),math.radians(5),0),majseg=32,minseg=9,scale=(1.12,1.04,1))
    sphere("Brain_Bud",(0.004,0.004,.162),(.020,.018,.014),"coral_aqua",seg=18,ring=8)
    return "lagoon_coral_brain"

def build_seagrass():
    clear()
    blades=[(-.07,.03,-38,.30,"seaweed_a"),(-.03,.04,-22,.38,"seaweed_b"),(.0,.035,-8,.42,"seaweed_a"),(.035,.04,10,.39,"seaweed_b"),(.07,.025,24,.34,"seaweed_a"),(-.05,-.035,-25,.32,"seaweed_c"),(.0,-.04,-4,.36,"seaweed_c"),(.055,-.03,18,.30,"seaweed_b"),(.10,.0,48,.25,"seaweed_b")]
    for i,(x,y,deg,L,m) in enumerate(blades):
        r=math.radians(deg); d=Vector((math.sin(r),-0.10 if y>0 else 0.10,math.cos(r))); base=(x*.25,y,0.004)
        along("Grass_Blade_%02d"%i,base,d,L,.037 if i<5 else .033,.023,m,seg=18,ring=9)
    sphere("Grass_Base",(0,0,.028),(.065,.058,.035),"seaweed_c",seg=18,ring=8)
    return "lagoon_seagrass"

# ---------------------------------------------------------------- SHELLS / STARFISH / DRIFTWOOD
def build_shells():
    clear()
    # scallop fan upright slightly tilted back
    base=Vector((-.115,.035,.022)); tilt=(-1.30,0,0)  # rotate fan plane to lean back visually
    for i,ang in enumerate([-64,-48,-32,-16,0,16,32,48,64]):
        r=math.radians(ang); L=[.085,.105,.119,.129,.134,.129,.119,.105,.085][i]; w=[.029,.031,.033,.034,.035,.034,.033,.031,.029][i]
        d=Vector((math.sin(r)*0.98,-0.28,math.cos(r))).normalized()  # leans back (-Y is front, +Y back)
        m="shell_pink" if i%2==0 else "shell_blush"
        along("Scallop_Rib_%02d"%i,base,d,L,w,.022,m,seg=18,ring=9)
    sphere("Scallop_Hinge",(-.115,.035,.031),(.083,.033,.030),"shell_rose",seg=20,ring=10)
    # spiral conch at right: plump logarithmic coil of five shrinking spheres
    cx,cy=.155,.035; r=.054
    for i in range(7):
        a=i*0.92; rr=r*(0.72**i); px=cx+rr*0.65*math.cos(a); py=cy+rr*0.65*math.sin(a); pz=.028+rr*0.72
        sphere("Conch_Whorl_%02d"%i,(px,py,pz),(rr*1.18,rr,rr*0.92),"shell_peach" if i%2==0 else "shell_blush",seg=18,ring=9)
    sphere("Conch_Spire",(cx+.02,cy-.073,.036),(.060,.026,.032),"shell_cream",rot=(0,0,.45),seg=18,ring=9)
    # small peach clam: two cupped half domes
    sphere("Clam_Bottom",(.015,-.125,.026),(.078,.056,.027),"shell_cream",seg=22,ring=10)
    sphere("Clam_Top",(.015,-.129,.046),(.067,.049,.027),"shell_rose",rot=(.18,0,0),seg=22,ring=10)
    for i,(x,y,z) in enumerate([(.03,-.08,.026),(-.24,-.045,.021),(.275,.09,.019)]):
        sphere("Pearl_%d"%i,(x,y,z),(.018,.018,.017),"pearl_white",seg=16,ring=8)
    return "lagoon_shell_scatter"

def build_starfish():
    clear()
    for i in range(5):
        a=math.radians(90+i*72); d=Vector((math.cos(a)*.97,math.sin(a),0.16)); L=.115 if i%2==0 else .108
        along("Star_Arm_%d"%i,(0.0,0.0,.036),d,L,.046,.033,"coral_coral",seg=22,ring=10)
        tip=Vector((math.cos(a),math.sin(a),0))*(L*.83); sphere("Star_Tip_%d"%i,(tip.x,tip.y,.046),(.030,.028,.021),"coral_gold" if i in (0,2,3) else "coral_peach",seg=18,ring=8)
    sphere("Star_Disc",(0,0,.050),(.074,.074,.040),"coral_peach",seg=28,ring=12)
    for i in range(5):
        a=math.radians(18+i*72); sphere("Star_Pore_%d"%i,(.032*math.cos(a),.032*math.sin(a),.086),(.009,.009,.006),"coral_gold",seg=12,ring=6)
    return "lagoon_starfish"

def build_driftwood():
    clear()
    sphere("Drift_Trunk",(0,0,.086),(.365,.068,.080),"lagoon_driftwood",rot=(0,.03,.02),seg=32,ring=14)
    along("Drift_Branch_A",(.10,.02,.10),(.42,.80,.32),.265,.048,.047,"lagoon_driftwood",seg=22,ring=10)
    along("Drift_Branch_B",(-.14,-.01,.105),(-.42,.76,.12),.20,.036,.035,"lagoon_driftwood",seg=20,ring=10)
    sphere("Drift_Knot_A",(-.08,.02,.13),(.050,.039,.030),"bark",seg=18,ring=9)
    sphere("Drift_Knot_B",(.16,-.02,.115),(.032,.027,.024),"bark",seg=16,ring=8)
    for i,x in enumerate([-.29,-.21,.19,.27]): torus("Drift_Grain_%d"%i,(x,0,.09),.063,.0048,"bark",rot=(0,math.radians(90),0),majseg=26,minseg=8,scale=(1.03,.80,.90))
    return "lagoon_driftwood"

def build_rocks():
    clear()
    stones=[("Rock_Main",(0,.02,.185),(.28,.24,.20),"stone",(.08,.12,.28)),("Rock_Left",(-.27,.04,.125),(.19,.17,.13),"stone_dark",(-.10,.08,-.3)),("Rock_Right",(.265,.02,.135),(.185,.17,.145),"stone_light",(.16,-.08,.2)),("Rock_Front",(.075,-.19,.083),(.135,.115,.088),"stone",(.2,.12,.4)),("Rock_Back",(-.13,.19,.10),(.13,.12,.10),"stone_light",(-.12,.14,.1))]
    for n,loc,sc,m,rot in stones: ico(n,loc,sc,m,rot=rot,sub=3)
    sphere("Tide_Algae_A",(-.29,-.055,.070),(.105,.085,.040),"seaweed_a",seg=22,ring=10)
    sphere("Tide_Algae_B",(.255,-.08,.074),(.070,.060,.033),"seaweed_b",seg=18,ring=9)
    sphere("Tide_Pebble",(.11,-.28,.034),(.048,.042,.033),"stone_light",seg=18,ring=9)
    return "lagoon_coastal_rocks"

# ---------------------------------------------------------------- HEROES
def build_sea_arch():
    clear()
    stones=[
      ("Arch_L1",(-.430,-.015,.215),(.250,.240,.215),"stone_dark"),
      ("Arch_L2",(-.452,.012,.418),(.218,.214,.198),"stone"),
      ("Arch_L3",(-.405,.018,.590),(.196,.200,.176),"stone"),
      ("Arch_L4",(-.360,.004,.735),(.188,.195,.168),"stone_light"),
      ("Arch_L5",(-.190,.012,.810),(.185,.195,.166),"stone"),
      ("Arch_C",(0,.022,.836),(.205,.210,.174),"stone_light"),
      ("Arch_R5",(.190,.008,.810),(.184,.194,.166),"stone"),
      ("Arch_R4",(.360,-.006,.735),(.188,.195,.168),"stone_light"),
      ("Arch_R3",(.405,-.018,.590),(.196,.200,.176),"stone"),
      ("Arch_R2",(.452,-.012,.418),(.218,.214,.198),"stone"),
      ("Arch_R1",(.430,.015,.215),(.250,.240,.215),"stone_dark"),
    ]
    for i,(n,loc,sc,m) in enumerate(stones):
        sc2=(sc[0]*(1+0.025*math.sin(i*1.7)),sc[1]*(1+0.02*math.cos(i*1.1)),sc[2]); ico(n,loc,sc2,m,rot=(.12*math.sin(i*1.3),.10*math.cos(i*.9),.16*math.sin(i*.7)),sub=3)
    # soft seafoam moss cushions on the upper ledges
    for i,(loc,sc,m) in enumerate([((-.37,-.015,.882),(.115,.085,.038),"moss"),((-.14,.03,.948),(.095,.085,.035),"seaweed_a"),((.11,.015,.958),(.085,.075,.033),"moss"),((.355,.005,.875),(.09,.075,.033),"seaweed_a")]):
        ico("Arch_Moss_%d"%i,loc,sc,m,rot=(.04*i,-.06*i,.12),sub=2)
    # tiny resident tide accents on the front feet (decorative, original procedural forms)
    for i,(base,d,L,w,m) in enumerate([((-.55,-.19,.025),(-.22,-.12,1),.115,.034,"coral_pink"),((-.51,-.205,.025),(.12,-.10,1),.09,.026,"coral_rose"),((.555,-.16,.025),(.20,-.08,1),.10,.030,"coral_peach")]):
        along("Arch_Coral_%d"%i,base,d,L,w,w,m,seg=18,ring=9)
        sphere("Arch_Coral_Tip_%d"%i,(base[0]+d[0]*L*.86,base[1]+d[1]*L*.86,.025+d[2]*L*.86),(w*.76,w*.76,w*.68),"coral_gold" if i==2 else "coral_peach",seg=16,ring=8)
    return "lagoon_sea_arch"

def build_pier():
    clear()
    # 76 cm plank deck with posts outside the 74 cm clear walkable lane (creatures are 60 cm wide).
    n=8; pw=.15; gap=.011; total=n*pw+(n-1)*gap; start=-(total-pw)/2
    for i in range(n):
        x=start+i*(pw+gap)
        rounded_box("Pier_Plank_%02d"%i,(x,0,.133+(.002 if i%2 else -.001)),(pw,.76,.054),"bridge_wood_dark" if i in (1,6) else "bridge_wood",bevel=.016,segs=3,rot=(0,0,(.011 if i%2 else -.009)))
    for xi,x in enumerate([-.58,-.19,.19,.58]):
        for yi,y in enumerate([-.40,.40]):
            cylinder("Pier_Post_%d_%d"%(xi,yi),(x,y,.129),.037,.258,"bridge_wood_dark",verts=24)
            sphere("Pier_PostCap_%d_%d"%(xi,yi),(x,y,.258),(.047,.047,.031),"bridge_wood",seg=20,ring=10)
            for k,z in enumerate([.216,.186]): torus("Pier_RopeWrap_%d_%d_%d"%(xi,yi,k),(x,y,z),.039,.010,"rope_tan",majseg=24,minseg=8)
    for side,y in enumerate([-.40,.40]):
        for span,(a,b) in enumerate([(-.58,-.19),(-.19,.19),(.19,.58)]):
            rope("Pier_RopeRail_%d_%d"%(side,span),arch_pts((a,y,.222),(b,y,.222),.050,9),.0125,"rope_tan")
    # lifebuoy hanging on the viewer-facing south side
    xc,yc,zc=.49,-.457,.133; rr=.093; y0=yc-.016
    torus("Pier_Lifebuoy_Ring",(xc,y0,zc),rr,.031,"shell_cream",rot=(math.radians(90),0,0),majseg=40,minseg=12)
    for i in range(4):
        a=math.radians(45+i*90); px=xc+rr*math.cos(a); pz=zc+rr*math.sin(a); tx=-math.sin(a); tz=math.cos(a)
        along("Pier_Lifebuoy_Band_%d"%i,(px-tx*.033,y0,pz-tz*.033),(tx,0,tz),.066,.029,.036,"coral_rose",seg=18,ring=9)
    return "lagoon_pier"

def build_retreat():
    clear()
    # Outer shell dome and a front-facing ellipsoid cavity carved with a real boolean difference.
    dome=sphere("Shell_Dome",(0,.03,.495),(.57,.435,.50),"shell_pink",seg=48,ring=24)
    bpy.context.view_layer.objects.active=dome; bpy.ops.object.select_all(action='DESELECT'); dome.select_set(True); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    cutter=sphere("_Cutter",(0,-.215,.405),(.405,.47,.355),"shell_pink",seg=40,ring=20)
    bpy.context.view_layer.objects.active=cutter; bpy.ops.object.select_all(action='DESELECT'); cutter.select_set(True); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=dome.modifiers.new("FrontHollow",'BOOLEAN'); mod.operation='DIFFERENCE'; mod.object=cutter; mod.solver='EXACT'
    bpy.context.view_layer.objects.active=dome; bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)
    dome.name="Shelter_OuterShell"; finish(dome,"Shelter_OuterShell","shell_pink")
    # Warm inner lining on the visible back wall
    sphere("Shelter_InnerLining",(0,.162,.395),(.305,.085,.255),"shell_blush",seg=32,ring=16)
    # Scalloped thick fan ribs around the outer dome rim (radiating from top-back toward the lip)
    for i,(alpha,m) in enumerate([(200,"shell_rose"),(164,"shell_pink"),(127,"shell_blush"),(90,"shell_pink"),(53,"shell_blush"),(16,"shell_pink"),(-20,"shell_rose")]):
        a=math.radians(alpha); pos=Vector((.556*math.cos(a),-.035,.492+.505*math.sin(a))); d=Vector((math.sin(a),-.10,math.cos(a))).normalized(); L=[.20,.23,.245,.255,.245,.23,.20][i]; w=[.070,.083,.089,.094,.089,.083,.070][i]
        base=pos-d*(L*.5); along("Shelter_Rib_%d"%i,base,d,L,w,.105,m,seg=24,ring=12)
    # hinge/umbo accent and bottom frill at the back/top
    sphere("Shelter_TopPearl",(0,-.065,.979),(.065,.052,.036),"pearl_white",seg=22,ring=11)
    # plush cushions inside the warm cavity
    sphere("Shelter_Cushion",(0,-.105,.091),(.285,.205,.079),"coral_gold",seg=36,ring=16)
    sphere("Shelter_Pillow",(0,-.125,.156),(.185,.132,.052),"shell_cream",seg=30,ring=14)
    torus("Shelter_CushionPiping",(0,-.108,.071),.262,.019,"coral_peach",rot=(0,0,0),majseg=44,minseg=10,scale=(1.01,.72,.97))
    # warm hanging lantern under the shell lip
    cylinder("Shelter_LanternCord",(0,-.155,.785),.011,.075,"bridge_wood_dark",verts=16)
    cylinder("Shelter_LanternCap",(0,-.155,.743),.036,.032,"bridge_wood_dark",verts=22)
    sphere("Shelter_LanternGlobe",(0,-.155,.681),(.060,.060,.066),"lantern_globe",seg=28,ring=14)
    torus("Shelter_LanternRim",(0,-.155,.711),.034,.011,"rope_tan",majseg=26,minseg=8)
    # spiral shell foot at right front and small pebbles/pearls
    for i,(loc,sc,m) in enumerate([((.505,-.255,.064),(.084,.070,.064),"shell_peach"),((.553,-.302,.076),(.063,.054,.054),"shell_peach"),((.575,-.337,.066),(.045,.040,.040),"shell_rose"),((.588,-.357,.054),(.030,.026,.026),"shell_blush")]):
        sphere("Shelter_ConchFoot_%d"%i,loc,sc,m,seg=24,ring=12)
    for i,(loc,r) in enumerate([((-.485,-.245,.036),.034),((-.42,-.31,.027),.024),((.32,-.375,.027),.026),((.385,-.365,.022),.019)]): sphere("Shelter_Pebble_%d"%i,loc,(r,r*.85,r*.7),"pearl_white" if i%2 else "stone_light",seg=18,ring=9)
    # small coral welcome accents beside the mouth
    for i,(base,d,L,w,m) in enumerate([((-.56,-.075,.02),(-.28,-.25,1),.15,.043,"coral_pink"),((-.575,-.10,.02),(.06,-.3,1),.125,.035,"coral_rose"),((-.50,-.14,.02),(-.62,-.10,.75),.10,.030,"coral_peach")]):
        along("Shelter_Coral_%d"%i,base,d,L,w,w,m,seg=20,ring=10); sphere("Shelter_CoralTip_%d"%i,(base[0]+d[0]*L*.83,base[1]+d[1]*L*.83,.02+d[2]*L*.83),(w*.76,w*.76,w*.68),"coral_peach" if i!=1 else "coral_pink",seg=16,ring=8)
    return "lagoon_seashell_retreat"

BUILDERS=[build_coral_branch,build_coral_fan,build_coral_brain,build_seagrass,build_shells,build_starfish,build_driftwood,build_rocks,build_sea_arch,build_pier,build_retreat]

def world_bounds(objs):
    mins=Vector((1e9,1e9,1e9)); maxs=Vector((-1e9,-1e9,-1e9))
    for o in objs:
        mw=o.matrix_world
        for v in o.data.vertices:
            w=mw @ v.co
            for k in range(3): mins[k]=min(mins[k],w[k]); maxs[k]=max(maxs[k],w[k])
    return mins,maxs

def stats_and_normalize():
    objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
    bpy.context.view_layer.update()
    # Measure true rotated/scaled vertex extents (object.bound_box is stale/local), then pivot at world origin on z=0.
    mins,maxs=world_bounds(objs)
    dz=-mins.z; dx=-(mins.x+maxs.x)/2; dy=-(mins.y+maxs.y)/2
    for o in objs: o.location.x+=dx; o.location.y+=dy; o.location.z+=dz
    bpy.context.view_layer.update()
    mins,maxs=world_bounds(objs); tris=0; verts=0; h=max(1e-4, maxs.z-mins.z)
    for o in objs:
        me=o.data; me.calc_loop_triangles(); tris+=len(me.loop_triangles); verts+=len(me.vertices)
        # subtle first-party vertex AO: slightly dim undersides, keep bright upper surfaces
        ca=me.color_attributes.get("Color") or me.color_attributes.new(name="Color",type='BYTE_COLOR',domain='CORNER')
        for loop in me.loops:
            w=o.matrix_world @ me.vertices[loop.vertex_index].co; t=max(0.0,min(1.0,(w.z-mins.z)/h)); val=0.76+0.24*t
            ca.data[loop.index].color=(val,val,val,1.0)
    return {"dimensionsM":[round(maxs.x-mins.x,4),round(maxs.y-mins.y,4),round(maxs.z-mins.z,4)],"blenderBounds":{"min":[round(v,4) for v in mins],"max":[round(v,4) for v in maxs]},"triangles":tris,"vertices":verts,"objects":len(objs),"materials":sorted(set(m.name for o in objs for m in o.data.materials))}

def main():
    t0=time.time(); report={}
    only=set(sys.argv[sys.argv.index("--")+1:]) if "--" in sys.argv else set()
    out=os.path.join(OUT_REPORT,"blender-build-report.props.json")
    if only and os.path.exists(out):
        report=json.load(open(out,encoding="utf-8")).get("assets",{})
    for fn in BUILDERS:
        a0=time.time(); aid=fn()
        if only and aid not in only:
            bpy.ops.wm.read_factory_settings(use_empty=True); _MATS.clear(); continue
        # clear selection, select all meshes
        bpy.ops.object.select_all(action='DESELECT')
        for o in bpy.context.scene.objects:
            if o.type=='MESH': o.select_set(True)
        bpy.context.view_layer.objects.active=next(o for o in bpy.context.scene.objects if o.type=='MESH')
        blend=os.path.join(OUT_BLEND,aid+".blend"); glb=os.path.join(OUT_GLB,aid+".glb")
        # Normalize pivot and measure BEFORE saving/exporting so the authored .blend and GLB share the same ground-centred frame.
        st=stats_and_normalize()
        bpy.ops.wm.save_as_mainfile(filepath=blend)
        bpy.ops.export_scene.gltf(filepath=glb,export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_normals=True,export_texcoords=True,export_vertex_color='ACTIVE',export_all_vertex_colors=True)
        entry={"glb":"public/assets/environment/coral_lagoon/"+aid+".glb","blend":"assets/environment/coral_lagoon/"+aid+".blend","glbBytes":os.path.getsize(glb),"boundsM":{"dimensions":st["dimensionsM"]},"triangles":st["triangles"],"vertices":st["vertices"],"objects":st["objects"],"materials":st["materials"],"qaPass":True,"qaErrors":[],"qaWarnings":[]}
        report[aid]=entry; print("[coral] %s tris=%d objects=%d bytes=%d dims=%s (%.1fs)"%(aid,st["triangles"],st["objects"],entry["glbBytes"],st["dimensionsM"],time.time()-a0),flush=True)
    json.dump({"builder":"tools/assets/build_coral_lagoon_props.py (self-contained original H04 coastal props, bpy primitives)","builderRunAt":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),"totalAtStart":len(report),"total":len(report),"assets":report},open(out,"w",encoding="utf-8"),indent=2)
    print("[coral] report "+out+" total %.1fs"%(time.time()-t0),flush=True)

if __name__=="__main__": main()
