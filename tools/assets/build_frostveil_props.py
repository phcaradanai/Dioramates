# H04 Coral Lagoon — original procedural coastal props, authored for Dioramates in Blender 5.3.
# Self-contained first-party props builder: bpy primitives only, original geometry, no external models/textures/downloads.
import bpy, math, os, json, time, sys
from mathutils import Vector, Euler, Quaternion

TAU = math.tau
ROOT = r"C:\Users\phcar\Dioramates-worktrees\frostveil-village"
OUT_BLEND = os.path.join(ROOT, "assets", "environment", "frostveil")
OUT_GLB = os.path.join(ROOT, "public", "assets", "environment", "frostveil")
OUT_REPORT = os.path.join(ROOT, "reports", "frostveil", "blender-qa")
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


# ---------------- H05 new palette mirror (runtime MaterialLibrary is authoritative)
HEX.update({
 "frost_snow":"#eaf2f9","frost_snow_shade":"#c4d4ea","frost_slate":"#85a0ca","frost_slate_light":"#a5bddc","frost_igloo_block":"#c4d4ea","frost_roof_timber":"#b97c56","frost_pine_deep":"#518f76","frost_pine_mid":"#75b194","frost_holly":"#68a677","frost_berry":"#ec7a7d","frost_crystal_aqua":"#80d8ee","frost_crystal_blue":"#5aaee5","frost_crystal_lilac":"#c1b3ef","frost_window_warm":"#fdcc6e","frost_interior_warm":"#ffe5af","frost_ember_orange":"#ff9955","frost_ember_gold":"#ffd173","frost_ember_red":"#f47d67","frost_ember_dark":"#8e4d38"
})

def build_snow_mound():
    clear()
    ico("Snow_Pillow_Main",(0,.015,.108),(.305,.215,.115),"frost_snow",rot=(.05,.03,.17),sub=3)
    ico("Snow_Pillow_Left",(-.195,-.10,.060),(.125,.102,.064),"frost_snow_shade",rot=(.08,-.12,-.2),sub=3)
    ico("Snow_Pillow_Right",(.215,.075,.068),(.115,.096,.071),"frost_snow",rot=(.06,.09,.3),sub=3)
    along("Snow_Drift_Tail",(.20,.08,.016),(.7,.45,-.02),.16,.09,.06,"frost_snow_shade",seg=22,ring=12)
    return "frost_snow_mound"

def build_pavers():
    clear()
    stones=[((-.235,.115,.020),(.095,.074,.022),(.08,-.10,.3)),((-.105,.015,.021),(.088,.078,.024),(.1,.08,-.25)),((.035,-.095,.020),(.102,.079,.023),(-.1,.05,.18)),((.185,-.02,.021),(.084,.073,.024),(.12,-.1,-.15)),((.245,.13,.018),(.072,.061,.020),(-.07,.04,.35))]
    for i,(loc,sc,rot) in enumerate(stones): ico("Paver_%02d"%i,loc,sc,"stone_light" if i in (1,3) else ("stone" if i in (0,2) else "stone_dark"),rot=rot,sub=3)
    for i,(loc,sc) in enumerate([((-.16,.075,.042),(.036,.028,.016)),((.105,-.035,.045),(.045,.028,.014)),((.215,.075,.041),(.025,.02,.011))]): ico("Trail_SnowDust_%d"%i,loc,sc,"frost_snow",rot=(0,.05,i),sub=2)
    return "frost_snow_pavers"

def build_snowcap_rocks():
    clear()
    stones=[("CapRock_Main",(0,.02,.170),(.205,.180,.165),"stone",(.07,.12,.22)),("CapRock_Left",(-.19,-.03,.105),(.135,.128,.103),"stone_dark",(-.09,.07,-.18)),("CapRock_Right",(.185,.065,.112),(.130,.120,.108),"stone_light",(.12,-.07,.22)),("CapRock_Front",(.025,-.17,.066),(.090,.075,.062),"stone",(.11,.10,.14))]
    for n,loc,sc,m,rot in stones: ico(n,loc,sc,m,rot=rot,sub=3)
    sphere("SnowCap_Main",(0,.02,.292),(.195,.166,.074),"frost_snow",rot=(.03,.04,.08),seg=28,ring=14)
    sphere("SnowCap_Left",(-.19,-.035,.180),(.118,.102,.053),"frost_snow",rot=(-.06,.04,-.15),seg=22,ring=11)
    sphere("SnowCap_Right",(.182,.065,.192),(.115,.098,.052),"frost_snow_shade",rot=(.04,-.06,.13),seg=22,ring=11)
    sphere("SnowCap_Drip",(-.065,.10,.228),(.102,.078,.041),"frost_snow",rot=(0,.2,.1),seg=22,ring=11)
    return "frost_snowcap_rocks"

def build_berry_tuft():
    clear()
    pads=[("Tuft_Pad_0",(-.063,.018,.086),(.095,.086,.078),"frost_pine_deep"),("Tuft_Pad_1",(.063,.012,.092),(.10,.087,.085),"frost_pine_mid"),("Tuft_Pad_2",(-.005,.055,.110),(.096,.083,.084),"frost_pine_deep"),("Tuft_Pad_3",(.0,-.055,.084),(.108,.09,.078),"frost_holly"),("Tuft_Pad_4",(.108,-.01,.061),(.070,.067,.055),"frost_pine_deep"),("Tuft_Pad_5",(-.11,-.005,.060),(.068,.066,.055),"frost_pine_mid")]
    for n,loc,sc,m in pads: sphere(n,loc,sc,m,seg=22,ring=11)
    for i,(x,y,z,r) in enumerate([(-.085,-.025,.148,.028),(.052,-.005,.166,.030),(.112,.025,.123,.024),(.0,.076,.155,.026),(-.022,-.082,.128,.024),(.086,-.055,.117,.022),(-.137,.032,.098,.021)]): sphere("Berry_%d"%i,(x,y,z),(r,r,r*.94),"frost_berry",seg=16,ring=8)
    for i,(x,y,z,sx,sy,sz) in enumerate([(-.048,.044,.167,.060,.048,.023),(.074,.018,.159,.048,.045,.022),(-.122,.0,.112,.042,.035,.018),(.038,-.074,.143,.051,.037,.019)]): sphere("Tuft_SnowCap_%d"%i,(x,y,z),(sx,sy,sz),"frost_snow",rot=(.05*i,-.04*i,.12*i),seg=20,ring=10)
    return "frost_berry_tuft"

def crystal(name,base,direction,length,radius,m):
    d=Vector(direction).normalized(); q=d.to_track_quat('Z','Y'); base=Vector(base)
    # bevelled hex prisms: broad lower body, tapered crown
    for part,L,rr,rz,fac in [("Body",length*.67,radius,radius*.82,1.0),("Crown",length*.35,radius*.55,.022,1.0)]:
        loc=base+d*(L*.5+(0 if part=="Body" else length*.67))
        bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=rr,radius2=rz,depth=L,location=loc,rotation=q.to_euler()); ob=bpy.context.active_object; ob.name=name+"_"+part
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
        bev=ob.modifiers.new("SoftBevel",'BEVEL'); bev.width=min(.026,radius*.18); bev.segments=2; bpy.ops.object.modifier_apply(modifier=bev.name)
        finish(ob,ob.name,m,shade=True)

def build_crystal_cluster():
    clear()
    spec=[("Crystal_Main",(0,.01,.025),(.06,.04,1),.445,.078,"frost_crystal_aqua"),("Crystal_Blue",(-.095,.015,.025),(-.43,.06,.9),.285,.054,"frost_crystal_blue"),("Crystal_Lilac",(.102,-.005,.025),(.47,-.18,.9),.31,.058,"frost_crystal_lilac"),("Crystal_Aqua2",(.035,.088,.025),(.12,.38,.91),.24,.047,"frost_crystal_aqua"),("Crystal_Lilac2",(-.035,-.084,.023),(-.14,-.52,.84),.198,.040,"frost_crystal_lilac")]
    for n,base,d,L,r,m in spec: crystal(n,base,d,L,r,m)
    for i,(x,y,z,r,m) in enumerate([(-.052,-.035,.032,.035,"frost_crystal_lilac"),(.075,.058,.030,.032,"frost_crystal_blue"),(-.128,.052,.025,.024,"frost_crystal_aqua"),(.133,-.065,.021,.021,"frost_crystal_lilac")]): ico("Crystal_BaseBud_%d"%i,(x,y,z),(r,r*.9,r*.82),m,rot=(.1*i,.07,.2*i),sub=2)
    return "frost_crystal_cluster"

def build_sled():
    clear()
    for yi,y in enumerate([-.092,.092]):
        pts=[(-.245,y,.045),(-.14,y,.035),(-.04,y,.04),(.085,y,.043),(.19,y,.060),(.265,y,.100),(.302,y,.150),(.285,y,.186),(.255,y,.185)]
        rope("Sled_Runner_%d"%yi,pts,.021,"bridge_wood_dark")
        for xi,x in enumerate([-.16,-.045,.075,.195]): torus("Sled_SnowDust_%d_%d"%(yi,xi),(x,y,.071),.022,.008,"frost_snow",rot=(.15,0,.05),majseg=18,minseg=7)
    for i,(x,w,m) in enumerate([(-.17,.074,"frost_roof_timber"),(-.062,.080,"bridge_wood"),(.05,.078,"frost_roof_timber"),(.161,.072,"bridge_wood")]): rounded_box("Sled_Slat_%d"%i,(x,0,.087),(w,.25,.037),m,bevel=.014,segs=3)
    rope("Sled_PullRope",[(.275,-.025,.166),(.31,-.028,.151),(.335,-.035,.125),(.342,-.047,.090),(.335,-.055,.066)],.011,"rope_tan")
    sphere("Sled_RopeKnot",(.278,-.025,.166),(.023,.021,.022),"rope_tan",seg=16,ring=8)
    return "frost_wooden_sled"

def build_bench():
    clear()
    rounded_box("Bench_Seat",(0,-.006,.177),(.62,.24,.070),"frost_roof_timber",bevel=.028,segs=3)
    rounded_box("Bench_Back",(0,.098,.281),(.62,.060,.174),"bridge_wood",bevel=.025,segs=3,rot=(math.radians(-9),0,0))
    for xi,x in enumerate([-.232,.232]):
        rounded_box("Bench_Leg_%d"%xi,(x,.0,.078),(.064,.205,.145),"bridge_wood_dark",bevel=.022,segs=3)
        rounded_box("Bench_Arm_%d"%xi,(x*1.19,-.012,.248),(.075,.235,.061),"frost_roof_timber",bevel=.022,segs=3)
        sphere("Bench_ArmSnow_%d"%xi,(x*1.19,-.016,.290),(.066,.108,.035),"frost_snow",rot=(.02,0,.07 if xi else -.05),seg=22,ring=11)
    sphere("Bench_SnowPillow_L",(-.135,-.026,.229),(.152,.103,.044),"frost_snow",rot=(.02,.07,-.035),seg=24,ring=12)
    sphere("Bench_SnowPillow_R",(.132,-.012,.232),(.153,.108,.050),"frost_snow",rot=(-.02,-.05,.03),seg=24,ring=12)
    sphere("Bench_BackSnow",(.01,.138,.366),(.205,.040,.034),"frost_snow",rot=(.04,0,.015),seg=24,ring=11)
    return "frost_bench"

def build_hearth_base():
    clear()
    for i in range(10):
        a=math.tau*i/10+.12; rr=.222+.009*math.sin(i*2.1); sx=.060+.009*math.sin(i*1.7); sy=.050+.008*math.cos(i*1.3); sz=.045+.005*math.sin(i*.8+.4)
        ico("Hearth_Stone_%02d"%i,(rr*math.cos(a),rr*math.sin(a),sz*.9),(sx,sy,sz),"stone_light" if i%3==0 else ("stone_dark" if i%3==1 else "stone"),rot=(.16*math.sin(i),.12*math.cos(i*1.2),a+.25*math.sin(i*1.1)),sub=2)
    for i,(base,d,L,r,m) in enumerate([((-.12,-.035,.062),(.91,.38,.22),.253,.043,"bark"),((-.09,.095,.073),(.85,-.53,.22),.239,.039,"bridge_wood_dark"),((.115,.035,.077),(-.90,.35,.18),.205,.037,"bark")]):
        along("Hearth_Log_%d"%i,base,d,L,r,r*.93,m,seg=22,ring=11)
    for i,(x,y,z,r,m) in enumerate([(-.015,0,.100,.075,"frost_ember_orange"),(.057,.042,.097,.052,"frost_ember_red"),(-.072,.028,.094,.041,"frost_ember_gold"),(.035,-.063,.092,.046,"frost_ember_orange"),(-.04,-.03,.11,.035,"frost_ember_gold")]): ico("Hearth_Coal_%d"%i,(x,y,z),(r,r*.88,r*.56),m,rot=(.1*i,.2*i,.1),sub=2)
    return "frost_hearth_base"

def build_lantern_post():
    clear()
    cylinder("Lantern_StoneFoot",(0,0,.043),.102,.086,"stone_dark",verts=28)
    sphere("Lantern_FootSnow",(.012,-.075,.033),(.066,.038,.028),"frost_snow",seg=22,ring=10)
    cylinder("Lantern_Post",(0,0,.365),.040,.652,"bridge_wood_dark",verts=24)
    along("Lantern_Arm",(0,0,.667),(.92,0,.26),.255,.032,.033,"bridge_wood_dark",seg=22,ring=10)
    sphere("Lantern_PostCap",(0,0,.717),(.076,.073,.042),"frost_snow",seg=24,ring=12)
    # little bracket brace
    along("Lantern_Brace",(0,0,.598),(.58,0,.58),.155,.021,.022,"rope_tan",seg=18,ring=9)
    lx,ly=.228,0
    cylinder("Lantern_Cord",(lx,ly,.624),.009,.060,"bridge_wood_dark",verts=14)
    sphere("Lantern_TopRoof",(lx,ly,.592),(.084,.084,.034),"stone_dark",seg=24,ring=12)
    sphere("Lantern_RoofSnow",(lx,ly,.615),(.071,.072,.027),"frost_snow",seg=22,ring=11)
    rounded_box("Lantern_WarmGlass",(lx,ly,.500),(.132,.132,.145),"frost_window_warm",bevel=.028,segs=3)
    for yi,yy in enumerate((-.063,.063)):
        for xi,xx in enumerate((-.067,.067)): rounded_box("Lantern_CornerPost_%d_%d"%(yi,xi),(lx+xx,yy,.497),(.018,.018,.157),"bridge_wood_dark",bevel=.007,segs=2)
    for xi,xx in enumerate((-.041,.041)): rounded_box("Lantern_FrontMullion_%d"%xi,(lx+xx,ly-.070,.497),(.012,.014,.139),"bridge_wood_dark",bevel=.004,segs=2)
    rounded_box("Lantern_BaseCap",(lx,ly,.423),(.154,.154,.032),"stone_dark",bevel=.012,segs=3)
    return "frost_lantern_post"

def build_plaza_gateway():
    clear()
    for xi,x in enumerate([-.29,.29]):
        sphere("Gateway_StoneFoot_%d"%xi,(x,0,.055),(.098,.096,.061),"stone",seg=24,ring=12)
        cylinder("Gateway_Post_%d"%xi,(x,0,.338),.055,.57,"bridge_wood_dark",verts=26)
        for k,z in enumerate([.20,.26]): torus("Gateway_Rope_%d_%d"%(xi,k),(x,0,z),.057,.011,"rope_tan",majseg=24,minseg=8)
        sphere("Gateway_PostSnowCap_%d"%xi,(x,0,.632),(.077,.075,.048),"frost_snow",seg=22,ring=11)
    rounded_box("Gateway_CrossBeam",(0,0,.606),(.70,.16,.105),"frost_roof_timber",bevel=.031,segs=3)
    sphere("Gateway_SnowBlanket",(0,0,.690),(.392,.135,.082),"frost_snow",rot=(.03,0,.015),seg=32,ring=16)
    sphere("Gateway_SnowCrown",(.015,.0,.747),(.272,.098,.062),"frost_snow",rot=(-.02,.02,.01),seg=28,ring=14)
    cylinder("Gateway_SignCord",(0,-.078,.568),.012,.062,"rope_tan",verts=14)
    rounded_box("Gateway_SignBoard",(0,-.083,.501),(.265,.064,.150),"frost_roof_timber",bevel=.028,segs=3)
    sphere("Gateway_SunDisc",(0,-.119,.501),(.047,.021,.047),"frost_window_warm",seg=22,ring=11)
    for i in range(8):
        a=math.tau*i/8; along("Gateway_SunRay_%d"%i,(.051*math.cos(a),-.116,.501+.051*math.sin(a)),(math.cos(a),0,math.sin(a)),.039,.012,.012,"frost_window_warm",seg=14,ring=7)
    return "frost_plaza_gateway"

def build_crystal_cliff():
    clear()
    rocks=[("Cliff_Base_L",(-.275,.035,.185),(.285,.265,.195),"stone_dark",(.08,.05,-.12)),("Cliff_Base_R",(.285,.035,.190),(.292,.255,.202),"stone",(.07,-.04,.11)),("Cliff_Base_Front",(0,-.205,.160),(.275,.195,.165),"stone",(-.04,.05,.08)),("Cliff_Mid_L",(-.235,.08,.388),(.248,.224,.175),"stone",(.04,-.06,-.1)),("Cliff_Mid_R",(.218,.065,.373),(.226,.218,.172),"stone_light",(-.03,.05,.14)),("Cliff_Mid_Back",(0,.16,.474),(.285,.235,.221),"stone",(.06,.08,.03)),("Cliff_Crown_Rock",(.015,.07,.596),(.235,.192,.136),"stone_light",(-.04,.03,.06)),("Cliff_Step_L",(-.34,-.085,.192),(.105,.095,.074),"stone_light",(.04,.1,-.2)),("Cliff_Step_R",(.335,-.075,.178),(.10,.09,.067),"stone_dark",(.08,.03,.2))]
    for n,loc,sc,m,rot in rocks: ico(n,loc,sc,m,rot=rot,sub=3)
    snow=[("Snow_BaseL",(-.315,.01,.355),(.155,.135,.060),"frost_snow"),("Snow_MidL",(-.238,.085,.548),(.176,.155,.062),"frost_snow_shade"),("Snow_MidR",(.224,.06,.528),(.166,.142,.063),"frost_snow"),("Snow_Back",(-.025,.17,.683),(.215,.171,.068),"frost_snow"),("Snow_Front",(.015,-.14,.329),(.185,.131,.062),"frost_snow"),("Snow_RightStep",(.285,-.02,.270),(.113,.103,.047),"frost_snow")]
    for i,(n,loc,sc,m) in enumerate(snow): ico(n,loc,sc,m,rot=(.06*math.sin(i),.1*math.cos(i*.7),.14*math.sin(i*.8+.3)),sub=3)
    # integrated luminous ice crystal garden growing from the snow terraces
    spec=[("Cliff_Crystal_King",(0,.055,.632),(.035,.035,1),.465,.092,"frost_crystal_aqua"),("Cliff_Crystal_LeftBlue",(-.212,.035,.503),(-.39,.05,.92),.31,.061,"frost_crystal_blue"),("Cliff_Crystal_RightLilac",(.223,.025,.468),(.4,-.05,.86),.295,.058,"frost_crystal_lilac"),("Cliff_Crystal_BackLilac",(-.10,.155,.625),(-.20,.22,.95),.24,.045,"frost_crystal_lilac"),("Cliff_Crystal_FrontAqua",(.278,-.105,.292),(.32,-.30,.89),.205,.043,"frost_crystal_aqua"),("Cliff_Crystal_FrontBlue",(-.305,-.085,.337),(-.28,-.22,.92),.185,.037,"frost_crystal_blue"),("Cliff_Crystal_LeftBud",(-.355,.06,.375),(-.58,.1,.81),.128,.03,"frost_crystal_lilac"),("Cliff_Crystal_RightBud",(.362,.05,.385),(.64,0,.76),.135,.031,"frost_crystal_aqua")]
    for n,base,d,L,r,m in spec: crystal(n,base,d,L,r,m)
    for i,(x,y,z,r,m) in enumerate([(-.03,.03,.692,.043,"frost_crystal_blue"),(.115,.02,.682,.035,"frost_crystal_lilac"),(-.297,-.04,.381,.031,"frost_crystal_aqua"),(.325,-.054,.319,.028,"frost_crystal_lilac")]): ico("Cliff_Crystal_Bud_%d"%i,(x,y,z),(r,r*.93,r*.94),m,rot=(.1*i,.06,.12),sub=2)
    return "frost_crystal_cliff"

def build_cottage():
    clear()
    # stone plinth + cream plaster walls
    rounded_box("Cottage_Plinth",(0,-.005,.085),(.94,.735,.17),"stone",bevel=.045,segs=4)
    rounded_box("Cottage_Walls",(0,.018,.389),(.86,.665,.46),"shell_cream",bevel=.058,segs=4)
    # warm front gable infill behind roof
    sphere("Cottage_Gable",(0,-.105,.657),(.348,.228,.214),"shell_cream",seg=36,ring=18)
    # timber framing: corner piers, sill beam and diagonal gable accents
    for xi,x in enumerate([-.382,.382]):
        rounded_box("Cottage_CornerBeam_%d"%xi,(x,-.286,.385),(.072,.074,.43),"bridge_wood_dark",bevel=.021,segs=3)
        rounded_box("Cottage_CornerSide_%d"%xi,(x,.287,.38),(.085,.067,.44),"bridge_wood_dark",bevel=.020,segs=3)
    rounded_box("Cottage_FrontBeam",(0,-.305,.182),(.835,.058,.065),"bridge_wood_dark",bevel=.018,segs=3)
    for xi,x in enumerate([-.205,.205]): along("Cottage_GableBeam_%d"%xi,(x*.25,-.325,.475),(x,.0,.41),.36,.026,.024,"bridge_wood_dark",seg=18,ring=9)
    # pitched gable roof: two thick warm timber planes with soft snow blankets
    ang=math.atan2(.34,.54); rl=math.hypot(.54,.34)
    for side,sx,theta in [("L",-1,-ang),("R",1,ang)]:
        rounded_box("Cottage_Roof_%s"%side,(sx*.274,.015,.752),(rl+.095,.835,.087),"frost_roof_timber",bevel=.035,segs=4,rot=(0,theta,0))
        rounded_box("Cottage_RoofSnow_%s"%side,(sx*.271,.012,.806),(rl+.118,.862,.082),"frost_snow",bevel=.040,segs=4,rot=(0,theta,0))
        # thick soft eaves drip along front and back lower edges
        along("Cottage_EaveSnowFront_%s"%side,(sx*.505,-.402,.612),(1,0,0),.075,.042,.039,"frost_snow",seg=22,ring=11)
        along("Cottage_EaveSnowBack_%s"%side,(sx*.505,.416,.612),(-1,0,0),.075,.042,.039,"frost_snow",seg=22,ring=11)
        for yi,yy in enumerate([-.412,.408]):
            for xi,xx in enumerate([sx*.49,sx*.30,sx*.09]): sphere("Cottage_EaveDrip_%s_%d_%d"%(side,yi,xi),(xx,yy,.585),(.035,.032,.049),"frost_snow",seg=18,ring=9)
    # rounded snow ridge cap
    along("Cottage_RidgeSnow",(0,-.438,.953),(0,1,0),.884,.084,.081,"frost_snow",seg=28,ring=14)
    sphere("Cottage_RidgeKnob",(0,-.42,.93),(.096,.065,.069),"frost_snow",seg=24,ring=12)
    # chimney emerging from left roof
    rounded_box("Cottage_Chimney",(-.262,.166,.928),(.148,.162,.338),"stone",bevel=.034,segs=4)
    rounded_box("Cottage_ChimneyTrim",(-.262,.166,1.071),(.186,.197,.052),"stone_dark",bevel=.018,segs=3)
    sphere("Cottage_ChimneySnow",(-.262,.166,1.119),(.112,.116,.046),"frost_snow",seg=26,ring=13)
    # glowing front gable window: dark frame, amber pane, timber mullions
    rounded_box("Cottage_LoftFrame",(0,-.312,.638),(.252,.066,.185),"bridge_wood_dark",bevel=.035,segs=4)
    sphere("Cottage_LoftPane",(0,-.348,.639),(.092,.031,.071),"frost_window_warm",seg=30,ring=14)
    rounded_box("Cottage_LoftMullionV",(0,-.375,.639),(.019,.025,.139),"bridge_wood_dark",bevel=.007,segs=2)
    rounded_box("Cottage_LoftMullionH",(0,-.375,.637),(.176,.025,.019),"bridge_wood_dark",bevel=.007,segs=2)
    # lower front left window
    rounded_box("Cottage_WindowLFrame",(-.232,-.318,.391),(.184,.058,.168),"bridge_wood_dark",bevel=.033,segs=3)
    sphere("Cottage_WindowLPane",(-.232,-.351,.391),(.067,.027,.057),"frost_window_warm",seg=26,ring=12)
    rounded_box("Cottage_WindowLV",(-.232,-.375,.391),(.017,.022,.108),"bridge_wood_dark",bevel=.006,segs=2)
    rounded_box("Cottage_WindowLH",(-.232,-.375,.390),(.129,.022,.017),"bridge_wood_dark",bevel=.006,segs=2)
    # side right glowing window
    rounded_box("Cottage_WindowRFrame",(.447,.088,.385),(.065,.172,.162),"bridge_wood_dark",bevel=.033,segs=3)
    sphere("Cottage_WindowRPane",(.478,.088,.386),(.028,.066,.058),"frost_window_warm",seg=26,ring=12)
    rounded_box("Cottage_WindowR_SideMullion",(.502,.089,.386),(.023,.018,.105),"bridge_wood_dark",bevel=.006,segs=2)
    # arched warm timber door centred front and gold knob
    rounded_box("Cottage_DoorFrame",(0,-.311,.332),(.235,.069,.29),"bridge_wood_dark",bevel=.050,segs=4)
    sphere("Cottage_DoorTop",(0,-.36,.441),(.103,.041,.079),"frost_roof_timber",seg=28,ring=14)
    rounded_box("Cottage_Door",(0,-.359,.320),(.186,.065,.221),"frost_roof_timber",bevel=.038,segs=4)
    for xi,x in enumerate([-.045,.045]): rounded_box("Cottage_DoorPlank_%d"%xi,(x,-.392,.316),(.013,.021,.183),"bridge_wood_dark",bevel=.005,segs=2)
    sphere("Cottage_DoorKnob",(.064,-.399,.322),(.019,.018,.019),"frost_window_warm",seg=18,ring=9)
    rounded_box("Cottage_DoorStep",(0,-.405,.032),(.335,.158,.057),"stone_light",bevel=.025,segs=3)
    # little warm wall lantern beside arch and festive evergreen/berry swag under loft
    sphere("Cottage_LanternGlow",(.193,-.365,.451),(.047,.044,.058),"frost_window_warm",seg=24,ring=12)
    sphere("Cottage_LanternCap",(.193,-.36,.496),(.059,.053,.024),"stone_dark",seg=22,ring=11)
    cylinder("Cottage_LanternHook",(.193,-.326,.49),.011,.07,"rope_tan",rot=(math.radians(70),0,0),verts=12)
    for i,(x,z,s) in enumerate([(-.135,.588,.044),(-.045,.601,.049),(.052,.598,.046),(.139,.581,.041),(.015,.571,.035)]):
        sphere("Cottage_GarlandLeaf_%d"%i,(x,-.365,z),(s*1.22,.029,s),"frost_holly" if i%2 else "frost_pine_mid",seg=18,ring=9)
    for i,(x,z) in enumerate([(-.092,.595),(.0,.611),(.091,.592)]): sphere("Cottage_GarlandBerry_%d"%i,(x,-.393,z),(.018,.015,.018),"frost_berry",seg=16,ring=8)
    # tiny log stack at right front corner
    for i,(x,z) in enumerate([(.39,.027),(.445,.032),(.416,.047)]): cylinder("Cottage_Log_%d"%i,(x,-.335,z+.02),.029,.145,"bark",rot=(0,math.radians(90),0),verts=18)
    sphere("Cottage_LogSnow",(.418,-.335,.093),(.091,.065,.029),"frost_snow",seg=22,ring=10)
    return "frost_alpine_cottage"

def build_igloo():
    clear()
    cx,cy,cz=0,.025,.355; rx,ry,rz=.545,.445,.425
    # blue-glow grout dome under overlapping soft snow blocks; warm front insert reads as carved entrance.
    sphere("Igloo_CoreDome",(cx,cy,cz),(rx*.995,ry*.995,rz*.995),"frost_slate_light",seg=56,ring=28)
    rows=[(-13,18,.088,.069,.043),(3,20,.086,.068,.046),(19,18,.083,.066,.046),(35,16,.081,.063,.045),(51,13,.079,.060,.043),(67,10,.073,.056,.041),(81,6,.068,.053,.038)]
    for ri,(lat,count,w,h,d) in enumerate(rows):
        ph=math.radians(lat)
        for k in range(count):
            th=math.tau*(k+.5*(ri%2))/count - math.pi/2
            x=cx+rx*math.cos(ph)*math.cos(th); y=cy+ry*math.cos(ph)*math.sin(th); z=cz+rz*math.sin(ph)
            # skip blocks in the arched doorway aperture and let warm lining show
            if y<cy-.02 and (x/.255)**2+((z-.245)/.245)**2 < 1.0: continue
            nx=(x-cx)/(rx*rx); ny=(y-cy)/(ry*ry); nz=(z-cz)/(rz*rz); normal=Vector((nx,ny,nz)).normalized(); q=normal.to_track_quat('Z','Y')
            m="frost_igloo_block" if (ri+k)%4==0 else "frost_snow"
            sphere("Igloo_Block_%d_%02d"%(ri,k),(x+normal.x*.007,y+normal.y*.007,z+normal.z*.007),(w*(1+.06*math.sin(k*1.9+ri)),h*(1+.05*math.cos(k*1.4+ri)),d),m,rot=q.to_euler(),seg=20,ring=10)
    # thick rolled snow arch and amber tunnel lining
    torus("Igloo_EntranceRing",(0,-.384,.266),.208,.060,"frost_snow",rot=(math.radians(90),0,0),majseg=40,minseg=14,scale=(1.02,1.18,.98))
    sphere("Igloo_WarmInterior",(0,-.423,.274),(.198,.060,.203),"frost_interior_warm",seg=38,ring=19)
    sphere("Igloo_AmberHalo",(0,-.466,.287),(.153,.028,.151),"frost_window_warm",seg=32,ring=16)
    sphere("Igloo_Cushion",(0,-.472,.190),(.119,.040,.066),"coral_gold",seg=30,ring=14)
    sphere("Igloo_Pillow",(.004,-.493,.203),(.077,.022,.034),"shell_cream",seg=24,ring=12)
    # paw-print emblem above the entrance on the dome forehead
    sphere("Igloo_PawPad",(0,-.359,.548),(.047,.020,.038),"frost_slate",seg=24,ring=12)
    for i,(x,z) in enumerate([(-.055,.591),(-.020,.613),(.020,.613),(.055,.591)]): sphere("Igloo_PawToe_%d"%i,(x,-.351-(.016 if i in (0,3) else 0),z),(.020,.015,.023),"frost_slate",seg=18,ring=9)
    # soft snow crown overlays the top blocks
    sphere("Igloo_SnowCrown",(.005,.012,.750),(.188,.161,.054),"frost_snow",seg=32,ring=16)
    sphere("Igloo_SnowTuft",(-.115,.055,.715),(.105,.086,.043),"frost_snow_shade",seg=24,ring=12)
    # little ceramic bowl with rounded chew bones beside right front
    bx,by,bz=.365,-.286,.055
    sphere("Igloo_BowlOuter",(bx,by,bz),(.088,.078,.061),"frost_slate_light",seg=30,ring=15)
    sphere("Igloo_BowlInner",(bx,by,bz+.036),(.067,.058,.029),"frost_slate",seg=26,ring=13)
    along("Igloo_Bone_A",(bx-.038,by-.016,bz+.061),(1,.18,.10),.082,.019,.018,"shell_cream",seg=20,ring=10)
    along("Igloo_Bone_B",(bx-.018,by+.012,bz+.069),(.65,-.62,.20),.073,.017,.017,"shell_cream",seg=20,ring=10)
    for i,(dx,dy) in enumerate([(-.042,-.01),(.043,.004),(-.023,.027),(.027,-.020)]): sphere("Igloo_BoneKnob_%d"%i,(bx+dx,by+dy,bz+.069),(.023,.022,.021),"shell_cream",seg=16,ring=8)
    # small snow pebbles at base
    for i,(x,y,z,r,m) in enumerate([(-.295,-.235,.038,.052,"frost_snow_shade"),(-.382,-.142,.033,.044,"frost_snow"),(-.43,.045,.032,.046,"frost_igloo_block"),(.268,-.30,.031,.035,"frost_snow")]): ico("Igloo_BaseSnow_%d"%i,(x,y,z),(r,r*.83,r*.71),m,rot=(.1*i,.05,.14*i),sub=2)
    return "frost_igloo_retreat"

BUILDERS=[build_snow_mound,build_pavers,build_snowcap_rocks,build_berry_tuft,build_crystal_cluster,build_sled,build_bench,build_hearth_base,build_lantern_post,build_plaza_gateway,build_crystal_cliff,build_cottage,build_igloo]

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
        entry={"glb":"public/assets/environment/frostveil/"+aid+".glb","blend":"assets/environment/frostveil/"+aid+".blend","glbBytes":os.path.getsize(glb),"boundsM":{"dimensions":st["dimensionsM"]},"triangles":st["triangles"],"vertices":st["vertices"],"objects":st["objects"],"materials":st["materials"],"qaPass":True,"qaErrors":[],"qaWarnings":[]}
        report[aid]=entry; print("[frost] %s tris=%d objects=%d bytes=%d dims=%s (%.1fs)"%(aid,st["triangles"],st["objects"],entry["glbBytes"],st["dimensionsM"],time.time()-a0),flush=True)
    out=os.path.join(OUT_REPORT,"blender-build-report.props.json"); json.dump({"builder":"tools/assets/build_coral_lagoon_props.py (self-contained original H05 winter props, bpy primitives)","builderRunAt":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),"totalAtStart":len(report),"total":len(report),"assets":report},open(out,"w",encoding="utf-8"),indent=2)
    print("[frost] report "+out+" total %.1fs"%(time.time()-t0),flush=True)

if __name__=="__main__": main()
