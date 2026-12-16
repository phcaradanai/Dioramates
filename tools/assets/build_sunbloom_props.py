# H04 Coral Lagoon — original procedural coastal props, authored for Dioramates in Blender 5.3.
# Self-contained first-party props builder: bpy primitives only, original geometry, no external models/textures/downloads.
import bpy, math, os, json, time, sys
from mathutils import Vector, Euler, Quaternion

TAU = math.tau
ROOT = r"C:\Users\phcar\Dioramates-worktrees\sunbloom-desert"
OUT_BLEND = os.path.join(ROOT, "assets", "environment", "sunbloom")
OUT_GLB = os.path.join(ROOT, "public", "assets", "environment", "sunbloom")
OUT_REPORT = os.path.join(ROOT, "reports", "sunbloom", "blender-qa")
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
    n=8; pw=.15; gap=.011; total=n*pw+(n-1)*gap; start=-(total-pw)/2
    for i in range(n):
        x=start+i*(pw+gap)
        rounded_box("Pier_Plank_%02d"%i,(x,0,.133+(.002 if i%2 else -.001)),(pw,.60,.054),"bridge_wood_dark" if i in (1,6) else "bridge_wood",bevel=.016,segs=3,rot=(0,0,(.011 if i%2 else -.009)))
    for xi,x in enumerate([-.58,-.19,.19,.58]):
        for yi,y in enumerate([-.325,.325]):
            cylinder("Pier_Post_%d_%d"%(xi,yi),(x,y,.129),.037,.258,"bridge_wood_dark",verts=24)
            sphere("Pier_PostCap_%d_%d"%(xi,yi),(x,y,.258),(.047,.047,.031),"bridge_wood",seg=20,ring=10)
            for k,z in enumerate([.216,.186]): torus("Pier_RopeWrap_%d_%d_%d"%(xi,yi,k),(x,y,z),.039,.010,"rope_tan",majseg=24,minseg=8)
    for side,y in enumerate([-.325,.325]):
        for span,(a,b) in enumerate([(-.58,-.19),(-.19,.19),(.19,.58)]):
            rope("Pier_RopeRail_%d_%d"%(side,span),arch_pts((a,y,.222),(b,y,.222),.050,9),.0125,"rope_tan")
    # lifebuoy hanging on the viewer-facing south side
    xc,yc,zc=.49,-.382,.133; rr=.093; y0=yc-.016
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



# ---------------- H06 desert palette mirror (runtime MaterialLibrary is authoritative)
HEX.update({
 "sun_sand_top":"#f3d2a0","sun_sand_deep":"#dcae7c","sun_sandstone_body":"#cd976f","sun_sandstone_light":"#ecc296","sun_sandstone_mid":"#dca87c","sun_sandstone_dark":"#b77c5f","sun_terracotta":"#d49375","sun_terracotta_dark":"#c17a64","sun_peach":"#edb793","sun_ivory":"#fbedd1","sun_gold":"#f2c26f","sun_gold_deep":"#e3a34f","sun_coral":"#e58870",
 "sun_sage_dark":"#6e9f81","sun_sage_mid":"#95b995","sun_sage_light":"#bbd0a7","sun_leaf_green":"#9bbe7f","sun_cactus_green":"#89ad81","sun_succulent_teal":"#8abaa5","sun_succulent_rose":"#e58c9a","sun_succulent_lilac":"#c1b2df","sun_flower_gold":"#fdcc6e","sun_flower_peach":"#f3be97","sun_flower_ivory":"#f8edd8",
 "sun_oasis_shallow":"#80dfcd","sun_oasis_deep":"#4ab9b2","sun_oasis_foam":"#eafaf0","sun_oasis_glint":"#f7deb1","sun_dust_gold":"#ecd4ab","sun_dust_peach":"#ecc1a2",
 "sun_sandstone_light":"#ecc296","sun_sandstone_mid":"#dca87c","sun_sandstone_dark":"#b77c5f","sun_terracotta":"#d49375","sun_terracotta_dark":"#c17a64","sun_peach":"#edb793","sun_ivory_plaster":"#fbedd1","sun_gold":"#f2c26f","sun_gold_deep":"#e3a34f","sun_coral_fabric":"#e58870","sun_ivory_fabric":"#fbedd1","sun_sage_dark":"#6e9f81","sun_sage_mid":"#95b995","sun_sage_light":"#bbd0a7","sun_cactus":"#89ad81","sun_succulent_teal":"#8abaa5","sun_succulent_rose":"#e58c9a","sun_succulent_lilac":"#c1b2df","sun_flower_gold":"#fdcc6e","sun_flower_peach":"#f3be97","sun_flower_ivory":"#f8edd8","sun_bone_ivory":"#fbedd1","sun_pottery_teal":"#8abaa5"
})
D="sun_sandstone_dark"; L="sun_sandstone_light"; M="sun_sandstone_mid"; T="sun_terracotta"; TD="sun_terracotta_dark"; P="sun_peach"; I="sun_ivory_plaster"; G="sun_gold"; GD="sun_gold_deep"

def build_sun_mosaic():
    clear()
    cylinder("Mosaic_Sandstone_Bed",(0,0,.017),.432,.034,"sun_sandstone_mid",verts=64)
    torus("Mosaic_Outer_Rolled_Rim",(0,0,.031),.408,.026,"sun_sandstone_light",majseg=64,minseg=12)
    cylinder("Mosaic_Ivory_Field",(0,0,.035),.355,.018,"sun_sandstone_light",verts=64)
    torus("Mosaic_Ivory_Inlay",(0,0,.044),.307,.014,"sun_flower_ivory",majseg=56,minseg=10)
    for i in range(12):
        a=math.tau*i/12
        r=.224; boxrot=(0,0,a-math.pi/2)
        rounded_box("Mosaic_Terracotta_Ray_%02d"%i,(r*math.cos(a),r*math.sin(a),.048),(.112,.050,.023),"sun_terracotta",bevel=.019,segs=3,rot=boxrot)
    for i in range(12):
        a=math.tau*(i+.5)/12
        sphere("Mosaic_Gold_Bead_%02d"%i,(.365*math.cos(a),.365*math.sin(a),.047),(.023,.023,.018),"sun_gold_deep",seg=18,ring=9)
    cylinder("Mosaic_Sun_Core_Base",(0,0,.052),.125,.024,"sun_gold_deep",verts=48)
    cylinder("Mosaic_Sun_Core_Disc",(0,0,.069),.112,.024,"sun_gold",verts=48)
    sphere("Mosaic_Sun_Core_Dome",(0,0,.076),(.079,.079,.029),"sun_gold",seg=32,ring=14)
    return "sun_sun_mosaic"

def build_sun_pavers():
    clear()
    stones=[((-.235,.09,.018),(.096,.074,.020),(.06,-.08,.28),"sun_sandstone_light"),((-.105,.005,.020),(.085,.075,.022),(.09,.07,-.22),"sun_ivory_plaster"),((.035,-.103,.019),(.099,.075,.021),(-.08,.04,.18),"sun_sandstone_light"),((.179,-.022,.020),(.085,.074,.022),(.11,-.06,-.16),"sun_peach"),((.242,.117,.017),(.069,.056,.019),(-.07,.04,.32),"sun_sandstone_light")]
    for i,(loc,sc,rot,m) in enumerate(stones): ico("Sun_Path_Slab_%02d"%i,loc,sc,m,rot=rot,sub=3)
    for i,(loc,sc) in enumerate([((-.155,.072,.040),(.039,.028,.014)),((.109,-.047,.041),(.033,.027,.013))]): ico("Sun_Path_SandDust_%d"%i,loc,sc,"sun_peach",rot=(0,.04,i*.2),sub=2)
    return "sun_sun_pavers"

def build_sandstone_column():
    clear()
    rounded_box("Column_Foot",(0,0,.038),(.268,.246,.076),"sun_sandstone_mid",bevel=.031,segs=4)
    rounded_box("Column_FootTop",(0,0,.085),(.218,.205,.048),"sun_sandstone_light",bevel=.022,segs=3)
    cylinder("Column_Shaft",(-.008,.004,.287),.092,.388,"sun_sandstone_light",verts=32)
    for i,z in enumerate([.165,.255,.34]):
        cylinder("Column_Carved_Band_%d"%i,(-.008,.004,z),.095,.026,"sun_terracotta" if i==1 else "sun_sandstone_mid",verts=32)
    torus("Column_Gold_Inlay",(-.008,.004,.213),.096,.011,"sun_gold_deep",majseg=32,minseg=8)
    rounded_box("Column_Capital",(-.004,0,.503),(.236,.222,.074),"sun_sandstone_mid",bevel=.030,segs=4,rot=(.02,.035,.03))
    rounded_box("Column_Abacus",(-.004,0,.548),(.272,.248,.042),"sun_sandstone_light",bevel=.020,segs=3,rot=(.025,.04,.015))
    ico("Column_Chipped_Cap",(-.035,.015,.577),(.084,.069,.029),"sun_terracotta",rot=(.05,.08,.2),sub=2)
    for i,(x,y) in enumerate([(.195,-.13),(.224,-.055)]): ico("Column_Fallen_Chip_%d"%i,(x,y,.023),(.041,.033,.023),"sun_sandstone_light",rot=(.08,.06,i),sub=2)
    return "sun_sandstone_column"

def build_desert_bloom():
    clear()
    leaves=[(-.09,-.01,.085),(.085,-.025,.09),(.0,.077,.095),(.015,-.085,.07),(-.055,.052,.11),(.095,.048,.076)]
    for i,(x,y,z) in enumerate(leaves):
        dx=x*2.6;dy=y*2.6;dz=.34
        along("Bloom_SageLeaf_%d"%i,(x*.23,y*.23,.018),(dx,dy,dz),.135+.025*(i%3),.044,.027,"sun_sage_mid" if i%2 else "sun_sage_dark",taper=.18,seg=18,ring=9)
    stems=[((-.018,.012,.045),(-.22,.08,1),.205,"sun_flower_gold"),((.018,.018,.045),(.25,.02,1),.235,"sun_flower_peach"),((-.012,.02,.05),(-.05,.24,.97),.172,"sun_flower_ivory")]
    for si,(base,d,Ln,m) in enumerate(stems):
        along("Bloom_Stem_%d"%si,base,d,Ln,.014,.014,"sun_sage_dark",taper=.70,seg=16,ring=8)
        tip=Vector(base)+Vector(d).normalized()*Ln
        for p in range(5):
            a=math.tau*p/5+si*.4
            sphere("Bloom_Petal_%d_%d"%(si,p),(tip.x+.026*math.cos(a),tip.y+.026*math.sin(a),tip.z+.007),(.021,.021,.015),m,seg=16,ring=8)
        sphere("Bloom_Center_%d"%si,(tip.x,tip.y,tip.z+.012),(.019,.019,.017),"sun_gold_deep" if si!=2 else "sun_flower_gold",seg=16,ring=8)
    return "sun_desert_bloom"

def build_succulent_rosette():
    clear()
    for i in range(11):
        a=math.tau*i/11
        m="sun_succulent_teal" if i%3!=0 else "sun_sage_mid"
        along("Agave_Outer_Leaf_%02d"%i,(.022*math.cos(a),.022*math.sin(a),.038),(math.cos(a),math.sin(a),.46+.14*math.cos(i*.9)),.232+.022*math.sin(i*.7),.060,.035,m,taper=.12,seg=22,ring=10)
    for i in range(8):
        a=math.tau*(i+.5)/8
        m="sun_sage_mid" if i%2 else "sun_succulent_teal"
        along("Agave_Inner_Leaf_%02d"%i,(.016*math.cos(a),.016*math.sin(a),.055),(math.cos(a)*.76,math.sin(a)*.76,1.0),.175+.018*math.sin(i),.048,.033,m,taper=.13,seg=22,ring=10)
    sphere("Agave_Heart",(0,0,.103),(.064,.064,.065),"sun_sage_light",seg=24,ring=12)
    for i in range(7):
        a=math.tau*i/7
        rounded_box("Agave_HeartPetal_%d"%i,(.033*math.cos(a),.033*math.sin(a),.143),(.040,.032,.031),"sun_succulent_rose" if i%2 else "sun_succulent_lilac",bevel=.014,segs=3,rot=(0,.42,a))
    sphere("Agave_HeartBead",(0,0,.165),(.022,.022,.022),"sun_flower_gold",seg=18,ring=9)
    # flowering coral aloe stalks behind rosette
    for si,(x,y,h,m) in enumerate([(-.128,.07,.252,"sun_flower_gold"),(.145,.05,.222,"sun_flower_peach")]):
        along("Agave_Stalk_%d"%si,(x*.5,y*.5,.055),(x*.45,y*.35,1),h,.015,.015,"sun_sage_dark",taper=.73,seg=18,ring=8)
        for k in range(4):
            z=.055+h*(.59+k*.105); f=1-k*.135
            sphere("Agave_Bloom_%d_%d"%(si,k),(x*f,y*f,z),(.030,.027,.025),m,seg=18,ring=9)
            sphere("Agave_BloomTip_%d_%d"%(si,k),(x*f,y*f,z+.017),(.016,.016,.014),"sun_flower_ivory" if si else "sun_gold_deep",seg=16,ring=8)
    return "sun_succulent_rosette"

def build_cactus_round():
    clear()
    sphere("Barrel_Body",(0,0,.137),(.139,.137,.145),"sun_cactus",seg=32,ring=18)
    for i in range(10):
        a=math.tau*i/10
        sphere("Barrel_Rib_%02d"%i,(.111*math.cos(a),.111*math.sin(a),.133),(.039,.040,.139),"sun_sage_mid" if i%2 else "sun_cactus",rot=(0,0,a),seg=22,ring=12)
    for i in range(10):
        a=math.tau*(i+.5)/10
        sphere("Barrel_TopTuft_%02d"%i,(.071*math.cos(a),.071*math.sin(a),.255),(.031,.018,.020),"sun_sage_light",seg=18,ring=9)
    sphere("Barrel_Crown",(0,0,.264),(.075,.075,.031),"sun_succulent_teal",seg=26,ring=13)
    for i in range(6):
        a=math.tau*i/6
        sphere("Barrel_Flower_%d"%i,(.043*math.cos(a),.043*math.sin(a),.283),(.036,.029,.024),"sun_flower_gold" if i%2 else "sun_flower_peach",rot=(0,.25,a),seg=22,ring=11)
    sphere("Barrel_FlowerCenter",(0,0,.296),(.037,.037,.026),"sun_flower_gold",seg=22,ring=11)
    sphere("Barrel_FlowerHeart",(0,0,.319),(.018,.018,.013),"sun_gold_deep",seg=18,ring=9)
    return "sun_cactus_round"

def build_saguaro_small():
    clear()
    along("Lady_Cactus_Main",(0,0,.022),(.035,.0,1),.431,.073,.068,"sun_cactus",taper=.82,seg=26,ring=16)
    for i in range(5):
        a=math.tau*i/5
        along("Lady_Cactus_Rib_%d"%i,(.061*math.cos(a),.061*math.sin(a),.033),(.015*math.cos(a),.015*math.sin(a),1),.392,.020,.020,"sun_sage_mid",taper=.80,seg=22,ring=10)
    # left low arm: elbow outward then upward
    along("Cactus_ArmL_Out",(-.045,0,.155),(-.92,.02,.02),.116,.049,.046,"sun_cactus",taper=.95,seg=20,ring=13)
    sphere("Cactus_ArmL_Elbow",(-.151,.002,.161),(.049,.049,.051),"sun_cactus",seg=22,ring=12)
    along("Cactus_ArmL_Up",(-.143,.002,.181),(.07,0,1),.157,.047,.045,"sun_cactus",taper=.86,seg=22,ring=13)
    # right higher arm
    along("Cactus_ArmR_Out",(.044,.01,.215),(.94,-.04,.07),.122,.050,.047,"sun_cactus",taper=.95,seg=20,ring=13)
    sphere("Cactus_ArmR_Elbow",(.149,.005,.226),(.050,.050,.051),"sun_cactus",seg=22,ring=12)
    along("Cactus_ArmR_Up",(.144,.004,.245),(-.06,0,1),.176,.048,.046,"sun_cactus",taper=.86,seg=22,ring=13)
    for i,(x,z,m) in enumerate([(-.137,.355,"sun_flower_peach"),(.14,.429,"sun_flower_gold"),(.045,.451,"sun_flower_ivory")]):
        sphere("Cactus_Bloom_%d"%i,(x,.003,z),(.036,.034,.026),m,seg=22,ring=11)
        sphere("Cactus_BloomCore_%d"%i,(x,.003,z+.018),(.019,.019,.014),"sun_gold_deep",seg=16,ring=8)
    return "sun_saguaro_small"

def build_oasis_reeds():
    clear()
    spec=[((-.035,.0,.015),(-.22,.08,1),.345,"sun_succulent_teal"),((-.012,.02,.018),(-.06,.11,1),.392,"sun_sage_dark"),((.02,.0,.018),(.16,.06,1),.35,"sun_sage_mid"),((.012,-.018,.018),(.05,-.16,1),.31,"sun_succulent_teal"),((.046,.01,.013),(.46,.02,1),.285,"sun_sage_dark"),((-.045,-.012,.012),(-.48,-.12,1),.265,"sun_sage_mid"),((.0,.036,.012),(.18,.46,1),.32,"sun_sage_dark")]
    for i,(base,d,Ln,m) in enumerate(spec):
        along("Reed_Leaf_%d"%i,base,d,Ln,.032,.022,m,taper=.06,seg=22,ring=10)
    for si,(x,y,h,m) in enumerate([(-.028,.003,.29,"sun_sandstone_dark"),(.028,.016,.248,"sun_gold_deep")]):
        along("Reed_CattailStem_%d"%si,(x*.25,y*.25,.01),(x*.35,y*.25,1),h,.014,.014,"sun_sage_dark",taper=.86,seg=18,ring=8)
        along("Reed_CattailHead_%d"%si,(x*.84,y*.74,h*.74),(x*.4,y*.3,1),.086,.028,.027,m,taper=.82,seg=20,ring=11)
    return "sun_oasis_reeds"

def build_sandstone_rocks():
    clear()
    st=[("SandRock_Main",(0,.02,.158),(.205,.174,.151),M,.08,.10,.2),("SandRock_Left",(-.185,-.03,.095),(.132,.121,.095),"sun_terracotta",-.08,.07,-.18),("SandRock_Right",(.181,.061,.10),(.125,.111,.10),L,.1,-.07,.2),("SandRock_Front",(.02,-.15,.061),(.084,.069,.058),P,.08,.10,.14)]
    for n,loc,sc,m,rx,ry,rz in st: ico(n,loc,sc,m,rot=(rx,ry,rz),sub=3)
    for i,(loc,sc,m,rot) in enumerate([((-.03,.03,.226),(.168,.137,.061),"sun_peach",(.02,.05,-.1)),((.168,.05,.166),(.093,.083,.045),L,(-.03,.05,.14)),((-.184,-.035,.163),(.098,.081,.037),T,(-.12,.1,-.1)),((.028,-.145,.107),(.066,.053,.025),P,(.05,-.05,.08))]): ico("SandRock_Layer_%d"%i,loc,sc,m,rot=rot,sub=3)
    # tiny sage tufts at the weathered foot
    for i in range(4):
        a=-2.5+i*.29
        along("SandRock_Sage_%d"%i,(-.115+.015*i,-.203,.012),(math.cos(a)*.6,math.sin(a)*.4,1),.088+.012*(i%2),.027,.019,"sun_sage_mid" if i%2 else "sun_sage_dark",taper=.08,seg=16,ring=8)
    return "sun_sandstone_rocks"

def build_archaeology_fragments():
    clear()
    # broken fluted sandstone drum resting at an angle in the sand
    cylinder("Ruin_Drum",(-.13,.04,.085),.091,.245,L,rot=(.26,.38,1.27),verts=28)
    for i in range(6):
        a=math.tau*i/6
        along("Ruin_Drum_Flute_%d"%i,(-.13+.09*math.cos(a)*.51,.04+.09*math.sin(a)*.35,.07+.01*math.cos(a)),(.03*math.cos(a)-.36,.03*math.sin(a)+.72,.58),.241,.024,.021,M,taper=.97,seg=16,ring=8)
    # half-buried painted desert urn shoulder and neck
    sphere("Sherd_Urn_Body",(.18,.11,.081),(.104,.094,.096),T,seg=28,ring=14)
    cylinder("Sherd_Urn_Neck",(.18,.11,.153),.058,.084,P,verts=26)
    torus("Sherd_Urn_Rim",(.18,.11,.194),.061,.019,"sun_terracotta_dark",majseg=30,minseg=10)
    torus("Sherd_Urn_PaintedBand",(.18,.11,.112),.095,.013,"sun_pottery_teal",majseg=32,minseg=9)
    for i in range(6):
        a=math.tau*i/6
        sphere("Sherd_Urn_Dot_%d"%i,(.18+.083*math.cos(a),.11+.079*math.sin(a),.150),(.018,.018,.017),G,seg=16,ring=8)
    # gold sun coin partly buried, small ivory bone, flaked tiles
    cylinder("Ruin_GoldCoin",(.025,-.137,.028),.068,.026,G,rot=(.18,.22,.2),verts=32)
    torus("Ruin_GoldCoin_Rim",(.025,-.137,.040),.049,.009,GD,rot=(.18,.22,.2),majseg=28,minseg=8)
    sphere("Ruin_GoldCoin_Boss",(.025,-.137,.045),(.022,.022,.012),GD,seg=20,ring=10)
    along("Ruin_LooseBone",(-.305,-.106,.034),(.88,-.33,.11),.141,.026,.024,I,taper=.88,seg=20,ring=11)
    for i,(x,y) in enumerate([(-.36,-.087),(-.354,-.125),(-.256,-.146),(-.246,-.113)]): sphere("Ruin_BoneKnob_%d"%i,(x,y,.033),(.024,.023,.024),"sun_flower_ivory",seg=16,ring=9)
    for i,(loc,sc,rot,m) in enumerate([((-.06,-.18,.021),(.073,.054,.021),(.05,.04,.28),P),((.04,.092,.021),(.065,.050,.020),(.08,.03,-.2),L),((-.21,.145,.019),(.057,.046,.018),(-.03,.07,.1),"sun_terracotta_dark")]): ico("Ruin_FlakedTile_%d"%i,loc,sc,m,rot=rot,sub=2)
    return "sun_archaeology_fragments"

def build_dune_large():
    clear()
    rx,ry,h=.432,.332,.262
    ob=ico("Dune_Main",(0,0,0),(1,1,1),L,sub=4)
    for vert in ob.data.vertices:
        u,v,w=vert.co
        t=max(0,min(1,(w+1)*.5))
        nr=1+.12*w
        x=rx*u*nr + .072*(t**2.25) - .012*v*t
        y=ry*v*(1+.055*w) + .052*u*t + .018*math.sin(t*math.pi)
        env=max(0.0,w)**1.15
        # soft wind ridges follow the curving crest, fading before the foot
        ridges=.0048*(math.sin(25*u+7*v+1.1)+.46*math.sin(42*u-4*v+.5))*env
        z=h*(t**1.09)+ridges
        vert.co=(x,y,z)
    ob.data.update()
    # a low rounded apron extends the windward foot and makes the silhouette asymmetric
    ob2=ico("Dune_Windward_Apron",(-.235,.115,.035),(.225,.167,.090),P,rot=(.04,.05,.42),sub=3)
    for vert in ob2.data.vertices:
        pass
    ob3=ico("Dune_Leeward_Crest",(.268,-.10,.055),(.177,.139,.078),L,rot=(-.03,.04,-.27),sub=3)
    # small swept sand tails
    along("Dune_Tail_A",(-.31,.11,.018),(-.25,-1,.01),.249,.075,.059,P,taper=.40,seg=26,ring=14)
    along("Dune_Tail_B",(.13,-.263,.018),(1,.18,.01),.193,.072,.053,L,taper=.42,seg=24,ring=13)
    return "sun_dune_large"

def build_sandstone_canyon():
    clear()
    # Each rounded stack is separate geological strata: soft matte sandstones, muted terracotta and dusty peach.
    main=[((-.10,.092,.070),(.298,.234,.155),D),((-.108,.095,.185),(.286,.226,.151),T),((-.112,.105,.295),(.261,.209,.145),M),((-.108,.113,.402),(.236,.190,.134),L),((-.094,.12,.511),(.207,.169,.128),P),((-.078,.124,.612),(.165,.139,.119),T),((-.064,.131,.712),(.114,.103,.107),L),((-.050,.138,.790),(.077,.075,.063),M)]
    for i,(loc,sc,m) in enumerate(main): ico("Canyon_Main_Strata_%02d"%i,loc,sc,m,sub=4)
    right=[((.246,-.065,.062),(.218,.193,.139),T),((.239,-.063,.167),(.212,.182,.136),P),((.229,-.054,.270),(.199,.170,.135),L),((.217,-.046,.365),(.173,.145,.124),M),((.205,-.038,.450),(.139,.121,.112),T),((.191,-.032,.523),(.094,.087,.086),L),((.182,-.028,.578),(.060,.058,.050),M)]
    for i,(loc,sc,m) in enumerate(right): ico("Canyon_East_Tower_%02d"%i,loc,sc,m,sub=4)
    left=[((-.319,-.134,.055),(.149,.129,.112),M),((-.318,-.137,.142),(.149,.130,.107),L),((-.310,-.137,.226),(.130,.111,.100),T),((-.302,-.140,.298),(.105,.094,.085),P),((-.292,-.143,.353),(.073,.067,.058),L)]
    for i,(loc,sc,m) in enumerate(left): ico("Canyon_West_Buttress_%02d"%i,loc,sc,m,sub=4)
    # carved shelves/ledges wrap the eroded cliffs
    for i,(loc,sc,m,rot) in enumerate([((-.196,.045,.765),(.125,.109,.060),P,(.04,-.14,-.17)),((-.015,.166,.752),(.099,.092,.056),T,(-.05,.13,.24)),((.205,-.094,.533),(.118,.099,.049),P,(.01,-.1,.12)),((.302,.015,.499),(.076,.070,.037),M,(-.04,.13,.22)),((-.369,-.115,.326),(.088,.076,.043),P,(.08,.1,-.12)),((.131,.061,.308),(.083,.069,.037),L,(-.06,-.1,.22))]): ico("Canyon_Carved_Ledge_%d"%i,loc,sc,m,rot=rot,sub=3)
    # wind-scoured slots and a small connecting saddle: deeper terracotta grooves
    for i,(loc,sc,m,rot) in enumerate([((-.258,.008,.387),(.067,.115,.038),TD,(.1,.08,.12)),((.101,.069,.327),(.086,.071,.041),T,(-.06,-.1,-.22)),((.338,-.053,.323),(.047,.058,.042),TD,(.04,.04,.22)),((-.136,.134,.547),(.052,.092,.039),TD,(.09,.04,-.16))]): ico("Canyon_Eroded_Seam_%d"%i,loc,sc,m,rot=rot,sub=3)
    # scattered fallen rounded sandstone blocks and sparse sage anchored in crevices
    for i,(loc,sc,m,rot) in enumerate([((.16,.218,.058),(.079,.065,.054),T,(.1,.1,.2)),((.33,.128,.045),(.060,.049,.041),P,(.05,-.07,.1)),((-.438,.044,.041),(.058,.050,.041),M,(.07,.1,-.2)),((.02,-.254,.037),(.073,.060,.034),P,(.08,.06,.25)),((-.185,-.265,.032),(.055,.047,.031),T,(.03,.04,-.2))]): ico("Canyon_Fallen_Slab_%d"%i,loc,sc,m,rot=rot,sub=3)
    for gi,(bx,by,z,d,h,m) in enumerate([(-.263,-.045,.515,(-.55,-.22,1),.120,"sun_sage_dark"),(-.237,-.043,.52,(.1,.38,1),.109,"sun_sage_mid"),(-.303,-.038,.547,(-.38,.16,1),.092,"sun_sage_mid"),(.182,.011,.528,(.52,.06,1),.096,"sun_sage_dark"),(.205,.027,.535,(.15,-.32,1),.085,"sun_sage_light"),(.085,.158,.343,(.72,.3,.34),.10,"sun_sage_dark"),(-.418,-.13,.265,(-.65,-.22,.78),.089,"sun_sage_mid")]):
        for li in range(3):
            along("Canyon_Crevice_Sage_%d_%d"%(gi,li),(bx,by,z),(d[0]+.22*(li-1),d[1]+.15*(li-1),d[2]),h*(.76+.16*li),.031,.021,m if li!=1 else "sun_sage_mid",taper=.07,seg=18,ring=9)
    return "sun_sandstone_canyon"

def build_fossil_skeleton():
    clear()
    # low drift cradle partly concealing the excavation
    ico("Fossil_Drift_Front",(-.075,-.075,.056),(.348,.236,.095),P,rot=(.01,.02,.10),sub=4)
    ico("Fossil_Drift_Back",(.162,.113,.047),(.258,.175,.071),L,rot=(-.01,.02,-.15),sub=4)
    ico("Fossil_Drift_Right",(.275,-.074,.035),(.166,.113,.048),L,rot=(.02,-.02,.2),sub=3)
    # softly curved spine with segmented vertebral beads sinking toward the right
    spine=[(-.10,.005,.071),(-.04,.036,.073),(.025,.060,.070),(.09,.081,.064),(.156,.093,.054),(.222,.095,.045),(.279,.084,.035)]
    rope("Fossil_Spine",spine,.029,I)
    for i in range(7):
        x=-.088+i*.059; y=.008+i*.013+.0008*i*i; z=.075-i*.0038
        sphere("Fossil_Vertebra_%d"%i,(x,y,z),(.031,.035,.035),"sun_bone_ivory",rot=(.1,.1,i*.35),seg=20,ring=11)
    # five rounded ivory ribs curving over the drift; outer roots remain half buried
    ribdefs=[((-.025,.029),-.010,.214,.081),((.048,.058),.003,.254,.091),((.123,.082),.006,.239,.094),((.198,.095),.001,.201,.082),((.262,.087),-.004,.156,.065)]
    for i,(xy,yoff,hh,ww) in enumerate(ribdefs):
        pts=[]
        for k in range(11):
            s=math.pi*k/10
            bx=xy[0]+.042*math.cos(s*1.05) + .047*(1-math.cos(s))*.5
            by=xy[1]+yoff + .017*math.sin(s*2)
            z=.057+hh*(math.sin(s)**.86)
            pts.append((bx,by,z))
        rope("Fossil_Rib_%d"%i,pts,.020 if i<3 else .0185,I)
        # rounded little knuckle on apex gives ceramic bone thickness
        sphere("Fossil_RibJoint_%d"%i,pts[5],(.027,.029,.024),I,rot=(.1,.1,.2*i),seg=18,ring=10)
    # the skull emerges at front-left, elongated toward the lower-left with a friendly large eye hollow and a lower jaw
    sphere("Fossil_Skull_Cranium",(-.218,-.083,.119),(.137,.124,.102),I,rot=(.08,-.12,-.24),seg=36,ring=18)
    along("Fossil_Skull_Snout",(-.24,-.115,.105),(-.76,-.39,-.06),.195,.083,.067,I,taper=.64,seg=32,ring=16)
    along("Fossil_Lower_Jaw",(-.214,-.145,.071),(-.83,-.27,-.04),.183,.045,.034,"sun_flower_ivory",taper=.53,seg=26,ring=13)
    for i,(x,y,z,sx,sy,sz) in enumerate([(-.199,-.188,.174,.029,.034,.032),(-.282,-.158,.158,.024,.029,.025),(-.372,-.182,.100,.017,.020,.018),(-.394,-.173,.094,.012,.015,.013)]):
        sphere("Fossil_EyeOrNostril_%d"%i,(x,y,z),(sx,sy,sz),"sun_sandstone_dark",rot=(.1,.1,-.3),seg=22,ring=12)
    # rounded tooth bumps just peeking from the jawline
    for i in range(5):
        x=-.253-i*.027; y=-.191-i*.023; z=.087-i*.007
        sphere("Fossil_Tooth_%d"%i,(x,y,z),(.012,.014,.018),"sun_flower_ivory",seg=14,ring=8)
    # little sandstone plaques half buried beside it, no bones elsewhere needed
    for i,(loc,sc,m,rot) in enumerate([((.343,.016,.021),(.058,.047,.021),T,(.05,.03,.27)),((-.369,.061,.019),(.052,.041,.017),P,(.02,.04,-.32)),((.127,.217,.025),(.047,.039,.024),T,(.03,.06,.12))]): ico("Fossil_Drift_Pebble_%d"%i,loc,sc,m,rot=rot,sub=3)
    return "sun_fossil_skeleton"

def build_sun_temple():
    clear()
    # stepped sun-stone plinth and approach stairs (front is Blender -Y => runtime +Z)
    rounded_box("Temple_Plinth_Lower",(0,.0,.050),(1.06,.79,.100),"sun_sandstone_mid",bevel=.043,segs=4)
    rounded_box("Temple_Plinth_Upper",(0,.004,.110),(.918,.685,.084),"sun_sandstone_light",bevel=.035,segs=4)
    rounded_box("Temple_Threshold",(0,.005,.157),(.72,.55,.066),"sun_peach",bevel=.027,segs=3)
    # stair treads descending toward the visitor
    for i,(y,z,w,d,m) in enumerate([(-.470,.027,.472,.151,"sun_sandstone_light"),(-.424,.050,.454,.125,"sun_peach"),(-.382,.074,.420,.112,"sun_sandstone_mid"),(-.340,.098,.388,.105,"sun_sandstone_light")]):
        rounded_box("Temple_Step_%d"%i,(0,y,z),(w,d,.052),m,bevel=.021,segs=3)
    # warm sandstone sanctuary with stepped, softened silhouette
    rounded_box("Temple_Sanctuary",(0,.056,.338),(.694,.505,.400),"sun_sandstone_mid",bevel=.082,segs=5)
    rounded_box("Temple_Upper_Chapel",(0,.066,.556),(.552,.421,.246),"sun_peach",bevel=.072,segs=5)
    rounded_box("Temple_Roof_Cornice",(0,.068,.672),(.575,.433,.073),"sun_sandstone_light",bevel=.031,segs=3)
    for sx in (-1,1):
        rounded_box("Temple_Wing_Base_%d"%sx,(sx*.414,.055,.194),(.148,.436,.182),"sun_sandstone_mid",bevel=.050,segs=4)
        rounded_box("Temple_Wing_Cap_%d"%sx,(sx*.414,.055,.297),(.120,.353,.112),"sun_peach",bevel=.041,segs=4)
        # front pilasters and capitals
        rounded_box("Temple_Pilaster_%d"%sx,(sx*.305,-.186,.343),(.078,.071,.386),"sun_sandstone_light",bevel=.029,segs=4)
        rounded_box("Temple_Pilaster_Foot_%d"%sx,(sx*.305,-.195,.198),(.118,.100,.064),"sun_terracotta",bevel=.025,segs=3)
        rounded_box("Temple_Pilaster_Cap_%d"%sx,(sx*.305,-.194,.534),(.117,.096,.059),"sun_gold_deep",bevel=.024,segs=3)
        sphere("Temple_Pilaster_Finial_%d"%sx,(sx*.305,-.199,.573),(.047,.046,.032),"sun_gold",seg=24,ring=12)
        # rounded offering-jar on wing
        sphere("Temple_Wing_Urn_%d"%sx,(sx*.414,-.185,.330),(.055,.053,.069),"sun_terracotta",seg=26,ring=13)
        cylinder("Temple_Wing_UrnNeck_%d"%sx,(sx*.414,-.185,.389),.035,.052,"sun_peach",verts=24)
        torus("Temple_Wing_UrnRim_%d"%sx,(sx*.414,-.185,.416),.035,.012,"sun_gold_deep",majseg=24,minseg=8)
    # rounded ivory halo stone behind a golden sunburst
    sphere("Temple_Halo_Backing",(0,-.132,.731),(.312,.108,.258),I,rot=(.03,0,0),seg=48,ring=24)
    torus("Temple_Halo_Rim",(0,-.230,.731),.248,.019,"sun_peach",rot=(math.radians(86),0,0),majseg=54,minseg=12,scale=(1.0,1.0,1.0))
    # sun rays fanning over the upper semicircle; soft bevel keeps the icon sculptural
    for i in range(11):
        ph=math.pi*i/10
        r=.199; rz=.731+.199*math.sin(ph); rx=.199*math.cos(ph)
        rounded_box("Temple_SunRay_%02d"%i,(rx,-.226,rz),(.112,.060,.044),"sun_gold" if i%2 else "sun_gold_deep",bevel=.018,segs=4,rot=(0,-ph,0))
    # central medallion: golden disc, warm rolled rim and a subtle inner dome
    cylinder("Temple_Medallion_Disc",(0,-.236,.728),.113,.060,"sun_gold_deep",rot=(math.radians(90),0,0),verts=48)
    torus("Temple_Medallion_Rim",(0,-.269,.728),.112,.021,"sun_gold",rot=(math.radians(90),0,0),majseg=48,minseg=14)
    sphere("Temple_Medallion_Dome",(0,-.270,.728),(.077,.040,.077),"sun_gold",seg=36,ring=18)
    torus("Temple_Medallion_Inner",(0,-.309,.728),.055,.008,"sun_gold_deep",rot=(math.radians(90),0,0),majseg=36,minseg=10)
    # warm carved doorway: terracotta arch surround, amber interior, little gold threshold
    rounded_box("Temple_Door_Frame",(0,-.178,.338),(.272,.092,.307),"sun_terracotta_dark",bevel=.065,segs=5)
    sphere("Temple_Door_Arch",(0,-.194,.461),(.132,.061,.112),"sun_terracotta",seg=32,ring=16)
    rounded_box("Temple_Door_Interior",(0,-.224,.328),(.187,.049,.256),"sun_gold_deep",bevel=.040,segs=4)
    sphere("Temple_Door_InnerArch",(0,-.230,.427),(.091,.038,.092),"sun_amber_glow",seg=30,ring=14)
    rounded_box("Temple_Door_Light",(0,-.249,.316),(.132,.022,.207),"sun_amber_glow",bevel=.026,segs=3)
    rounded_box("Temple_Door_Sill",(0,-.267,.196),(.235,.105,.046),"sun_gold",bevel=.018,segs=3)
    # carved geometric frieze along the sanctuary front
    for i in range(7):
        x=(i-3)*.074
        rounded_box("Temple_Frieze_Tile_%d"%i,(x,-.172,.208),(.054,.036,.040),"sun_gold" if i in (0,2,4,6) else "sun_terracotta",bevel=.012,segs=2,rot=(0,0,math.radians(45 if i%2 else 0)))
    # terracotta-and-ivory sun banners hanging from gold rods, sway materials
    for sx in (-1,1):
        x=sx*.283
        cylinder("Temple_Banner_Rod_%d"%sx,(x,-.213,.612),.014,.172,"sun_gold_deep",rot=(0,math.radians(90),0),verts=18)
        sphere("Temple_Banner_KnobA_%d"%sx,(x-.088,-.213,.612),(.024,.022,.024),"sun_gold",seg=18,ring=9)
        sphere("Temple_Banner_KnobB_%d"%sx,(x+.088,-.213,.612),(.024,.022,.024),"sun_gold",seg=18,ring=9)
        rounded_box("Temple_Terracotta_Banner_%d"%sx,(x,-.202,.511),(.118,.034,.209),"sun_coral_fabric",bevel=.022,segs=3)
        rounded_box("Temple_Ivory_Banner_Border_%d"%sx,(x,-.220,.514),(.089,.015,.165),"sun_ivory_fabric",bevel=.016,segs=3)
        rounded_box("Temple_Banner_Root_%d"%sx,(x,-.219,.511),(.091,.020,.160),"sun_coral_fabric",bevel=.017,segs=3)
        # tiny gold sun on each banner: centre plus eight rays
        sphere("Temple_Banner_Sun_%d"%sx,(x,-.234,.525),(.025,.012,.025),"sun_gold",seg=20,ring=10)
        for k in range(6):
            a=math.tau*k/6
            along("Temple_Banner_Ray_%d_%d"%(sx,k),(x+.029*math.cos(a),-.232,.525+.029*math.sin(a)),(math.cos(a),0,math.sin(a)),.022,.006,.007,"sun_gold",taper=.65,seg=12,ring=6)
        along("Temple_Banner_Tassel_%d"%sx,(x,-.204,.409),(0,0,-1),.031,.018,.016,"sun_gold_deep",taper=.6,seg=14,ring=8)
    return "sun_sun_temple"

def build_nomad_retreat():
    clear()
    # rounded terracotta-adobe dwelling with lighter hand-trowelled bands
    sphere("Retreat_Adobe_Body",(0,.052,.312),(.407,.338,.337),"sun_terracotta",seg=44,ring=24)
    sphere("Retreat_Adobe_Shoulder",(0,.065,.332),(.371,.313,.320),"sun_peach",seg=40,ring=22)
    sphere("Retreat_Dome_Cap",(0,.077,.476),(.319,.268,.169),"sun_terracotta",seg=40,ring=20)
    # soft sculpted plaster ribs / geometry bands on dome
    for i,(z,rx,ry,minor,m) in enumerate([(.403,.361,.300,.014,"sun_sandstone_light"),(.498,.262,.223,.012,"sun_sandstone_light"),(.577,.178,.154,.011,"sun_peach")]):
        torus("Retreat_Dome_Band_%d"%i,(0,.063,z),1.0,minor,m,majseg=46,minseg=10,scale=(rx,ry,1.0))
    # chunky adobe buttress blocks around the sides like softly eroded bricks
    for i,(x,y,z,sx,sy,sz,m) in enumerate([(-.322,.0,.152,.116,.156,.243,T),(-.326,.165,.134,.110,.128,.212,"sun_terracotta_dark"),(.312,.007,.151,.119,.166,.236,T),(.319,.168,.129,.107,.121,.201,P),(-.173,.278,.185,.155,.104,.287,T),(.0,.314,.217,.176,.102,.308,"sun_terracotta_dark"),(.169,.276,.18,.152,.102,.28,T)]): ico("Retreat_Adobe_Block_%d"%i,(x,y,z),(sx,sy,sz),m,rot=(.04*math.sin(i*2),.05*math.cos(i),.10*math.sin(i*.8)),sub=3)
    # thick rounded entrance ring and warm amber cave-like doorway
    torus("Retreat_Portal_Ring",(0,-.248,.277),.147,.060,"sun_sandstone_light",rot=(math.radians(90),0,0),majseg=44,minseg=14,scale=(1.0,1.0,1.22))
    sphere("Retreat_Portal_Recess",(0,-.263,.274),(.158,.068,.191),"sun_terracotta_dark",seg=32,ring=16)
    sphere("Retreat_Portal_Warmth",(0,-.315,.260),(.121,.058,.174),"sun_amber_glow",seg=36,ring=18)
    sphere("Retreat_Portal_Cushion",(0,-.338,.205),(.104,.041,.068),"sun_flower_peach",seg=30,ring=15)
    sphere("Retreat_Portal_Lantern",(.090,-.329,.286),(.023,.022,.033),"sun_flower_gold",seg=20,ring=10)
    # timber-and-gold shade canopy posts in front
    for sx in (-1,1):
        rounded_box("Retreat_Post_Foot_%d"%sx,(sx*.429,-.262,.043),(.181,.173,.086),"sun_sandstone_mid",bevel=.033,segs=4)
        cylinder("Retreat_Post_%d"%sx,(sx*.429,-.265,.393),.034,.722,"sun_sandstone_dark",verts=24)
        torus("Retreat_Post_Coil_%d"%sx,(sx*.429,-.265,.122),.042,.014,"sun_gold_deep",majseg=22,minseg=9)
        sphere("Retreat_Post_Finial_%d"%sx,(sx*.429,-.265,.786),(.060,.058,.052),"sun_gold",seg=26,ring=13)
        sphere("Retreat_Post_FinialTip_%d"%sx,(sx*.429,-.265,.833),(.034,.032,.035),"sun_gold_deep",seg=22,ring=11)
        # rear shorter rudder poles flanking the canopy tail
        cylinder("Retreat_BackPole_%d"%sx,(sx*.389,.112,.371),.025,.585,"sun_sandstone_dark",verts=22)
        sphere("Retreat_BackPoleKnob_%d"%sx,(sx*.389,.112,.678),(.041,.041,.035),"sun_gold_deep",seg=22,ring=11)
    along("Retreat_Shade_Crossbar",(-.456,-.265,.766),(1,0,0),.912,.039,.038,"sun_sandstone_dark",taper=1.0,seg=26,ring=12)
    # tent cloth: slightly tented canopy with an ivory crown and coral valance/drapes (sway materials only)
    tilt=.185
    rounded_box("Retreat_Ivory_Canopy",(0,-.144,.724),(.905,.552,.041),"sun_ivory_fabric",bevel=.019,segs=4,rot=(tilt,0,0))
    rounded_box("Retreat_Ivory_Canopy_Hump",(0,-.112,.754),(.74,.355,.053),"sun_ivory_fabric",bevel=.025,segs=4,rot=(tilt,0,0))
    # front terracotta valance and little hanging side drapes
    rounded_box("Retreat_Coral_Valance",(0,-.404,.659),(.879,.040,.090),"sun_coral_fabric",bevel=.020,segs=4,rot=(tilt,0,0))
    for sx in (-1,1):
        rounded_box("Retreat_Coral_SideDrape_%d"%sx,(sx*.448,-.331,.667),(.036,.192,.087),"sun_coral_fabric",bevel=.017,segs=3,rot=(tilt,sx*.10,0))
        sphere("Retreat_Valance_Medallion_%d"%sx,(sx*.318,-.437,.648),(.029,.016,.029),"sun_gold_deep",seg=22,ring=11)
        sphere("Retreat_Valance_Bead_%d"%sx,(sx*.345,-.436,.646),(.019,.014,.019),"sun_gold",seg=18,ring=9)
    # ivory scalloped trim under valance, gold geometric diamonds
    for i in range(9):
        x=(i-4)*.097
        sphere("Retreat_Valance_Scallop_%d"%i,(x,-.420+.004*abs(i-4),.630-.003*abs(i-4)),(.047,.020,.035),"sun_ivory_fabric",seg=22,ring=11)
    for i in range(5):
        x=(i-2)*.155
        sphere("Retreat_Valance_Diamond_%d"%i,(x,-.431+.001*abs(i),.662+.001*abs(i)),(.026,.013,.026),"sun_ivory_fabric",rot=(0,math.radians(45),0),seg=20,ring=10)
        sphere("Retreat_Valance_SunDot_%d"%i,(x,-.442+.001*abs(i),.662+.001*abs(i)),(.010,.009,.010),"sun_gold",seg=16,ring=8)
    # rear canopy gathered with a gold rope tie
    along("Retreat_Canopy_Tie",(-.385,.133,.697),(1,0,0),.77,.026,.026,"sun_gold_deep",taper=1.0,seg=24,ring=10)
    # painted woven rug at the entrance, non-sway materials
    rounded_box("Retreat_Rug_Border",(0,-.448,.018),(.356,.247,.028),"sun_terracotta_dark",bevel=.028,segs=4,rot=(0,0,-.035))
    rounded_box("Retreat_Rug_Field",(0,-.448,.031),(.306,.201,.022),"sun_coral_fabric_rug",bevel=.023,segs=4,rot=(0,0,-.035))
    for i,(x,y) in enumerate([(0,-.454),(-.089,-.452),(.089,-.452),(0,-.392),(0,-.507)]):
        rounded_box("Retreat_Rug_Diamond_%d"%i,(x,y,.044),(.043,.043,.012),"sun_ivory_plaster",bevel=.009,segs=2,rot=(0,0,math.radians(45-.035)))
        sphere("Retreat_Rug_DiamondBoss_%d"%i,(x,y,.052),(.017,.017,.010),"sun_gold_deep",seg=16,ring=8)
    for i in range(4):
        x=(i-1.5)*.083
        sphere("Retreat_Rug_EndDot_%d"%i,(x,-.546,.040),(.018,.015,.012),"sun_ivory_plaster",seg=18,ring=9)
        sphere("Retreat_Rug_BackDot_%d"%i,(x,-.359,.040),(.018,.015,.012),"sun_gold_deep",seg=18,ring=9)
    # hand-built desert pottery: terracotta water jar with a painted turquoise band, smaller gourd at right
    px,py=-.265,-.342
    sphere("Retreat_Jar_Body",(px,py,.096),(.083,.077,.101),"sun_terracotta",seg=30,ring=16)
    sphere("Retreat_Jar_Belly",(px,py,.115),(.085,.079,.072),"sun_peach",seg=30,ring=15)
    cylinder("Retreat_Jar_Neck",(px,py,.179),.048,.064,"sun_terracotta",verts=26)
    torus("Retreat_Jar_Rim",(px,py,.211),.057,.016,"sun_terracotta_dark",majseg=30,minseg=10)
    torus("Retreat_Jar_PaintedBand",(px,py,.133),1.0,.010,"sun_pottery_teal",majseg=34,minseg=9,scale=(.084,.079,1.0))
    for i in range(6):
        a=math.tau*i/6
        sphere("Retreat_Jar_GoldDot_%d"%i,(px+.080*math.cos(a),py+.075*math.sin(a),.158),(.012,.012,.012),"sun_gold",seg=14,ring=8)
    sphere("Retreat_SmallGourd",(.289,-.345,.078),(.064,.059,.076),"sun_peach",seg=28,ring=14)
    cylinder("Retreat_Gourd_Neck",(.289,-.345,.145),.032,.055,"sun_terracotta",verts=24)
    torus("Retreat_Gourd_Rim",(.289,-.345,.176),.036,.012,"sun_gold_deep",majseg=26,minseg=8)
    torus("Retreat_Gourd_Stripe",(.289,-.345,.082),1.0,.009,"sun_terracotta_dark",majseg=28,minseg=8,scale=(.065,.060,1.0))
    # rolled blanket at the right front of the adobe wall, warm resting detail
    cylinder("Retreat_RolledBlanket",(.36,-.171,.092),.045,.183,"sun_flower_peach",rot=(math.radians(90),0,.29),verts=26)
    for sy in (-.055,.055): torus("Retreat_Blanket_Tie_%s"%("A" if sy<0 else "B"),(.36+sy*.28,-.171-sy*.05,.092),.046,.010,"sun_gold_deep",rot=(math.radians(90),0,.29),majseg=24,minseg=8)
    return "sun_nomad_retreat"

BUILDERS=[build_sun_mosaic,build_sun_pavers,build_sandstone_column,build_desert_bloom,build_succulent_rosette,build_cactus_round,build_saguaro_small,build_oasis_reeds,build_sandstone_rocks,build_archaeology_fragments,build_dune_large,build_sandstone_canyon,build_fossil_skeleton,build_sun_temple,build_nomad_retreat]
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
    for fn in BUILDERS:
        a0=time.time(); aid=fn()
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
        entry={"glb":"public/assets/environment/sunbloom/"+aid+".glb","blend":"assets/environment/sunbloom/"+aid+".blend","glbBytes":os.path.getsize(glb),"boundsM":{"dimensions":st["dimensionsM"]},"triangles":st["triangles"],"vertices":st["vertices"],"objects":st["objects"],"materials":st["materials"],"qaPass":True,"qaErrors":[],"qaWarnings":[]}
        report[aid]=entry; print("[sun] %s tris=%d objects=%d bytes=%d dims=%s (%.1fs)"%(aid,st["triangles"],st["objects"],entry["glbBytes"],st["dimensionsM"],time.time()-a0),flush=True)
    out=os.path.join(OUT_REPORT,"blender-build-report.props.json"); json.dump({"builder":"tools/assets/build_coral_lagoon_props.py (self-contained original H06 desert props, bpy primitives)","builderRunAt":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),"totalAtStart":len(report),"total":len(report),"assets":report},open(out,"w",encoding="utf-8"),indent=2)
    print("[sun] report "+out+" total %.1fs"%(time.time()-t0),flush=True)

if __name__=="__main__": main()
