"""Catalog paint in the Golden Base azimuth/height UV space."""
import bpy, numpy as np, struct, zlib
import build as p
import golden_base as g

# Lower body, crown, flank, foot, horn root/middle/tip
palettes = [
    '',
    'FFCF9F FFDDC0 FFF0DC FFCA96 E76C61 FF8872 FFAD8D',
    'FFE3BD D49561 FFE8BE F9D5AC C88752 F4B878 FFD293',
    '756975 948597 D5C3C9 D5BDC4 695B6C 918196 B09EB0',
    'F6AD81 E68D80 FFE09B EC9A85 96565D B87573 D99482',
    'F6B549 FFDF89 FFF1BB F6BB60 FFE769 FFC247 FF9047',
    'BDA6E3 9DBEFA D4FAFF C4AFEE 699AE4 A4F9FF 70ABFF',
    '614958 776785 E5A375 755566 673E40 DE865F BE756B',
]

def paint(i,out):
    low,high,accent,*_=palettes[i].split()
    def rgb(c): return np.array(list(bytes.fromhex(c)),float)
    n=1024
    s=np.abs((np.arange(n)+.5)/n-.5)[None,:]
    v=1-((np.arange(n)+.5)/n)[:,None]
    clip=lambda a:np.clip(a,0,1)
    color=np.zeros((n,n,3))+rgb(low)
    def layer(c,a): color[:]+=(rgb(c)-color)*clip(a)[...,None]
    layer(high,clip((v-.25)/.73)**1.4)
    if i==7: layer('AC8993',.58*np.exp(-((s/.104)**4+((v-.546)/.206)**2)))
    wave=.31+.068*np.sin((s-.118)*23)
    if i==3: wave=.28+.066*np.abs(np.cos(s*30))**.46
    if i in (2,3,5): layer(accent,(wave-v)*160 if i==3 else (wave-v)*95*clip((s-.112)*18))
    if i==5: layer(accent,(1-(s/.072)**2-((v-.05)/.18)**2)*15)
    if i in (4,6,7):
        entry=0 if i==4 else .099
        width=.076 if i==4 else .055*clip((s-entry)*13)
        layer(accent,(width-np.abs(v-wave))*175*clip((.485-s)*28))
    if i in (2,3,4,5,6,7):
        spots={2:[(.18,.52),(.22,.60),(.246,.48)],3:[(.168,.46),(.206,.54),(.25,.47)],
               4:[(.17,.55),(.21,.63)],5:[(.16,.53),(.20,.59),(.24,.54)],
               6:[(.195,.57)],7:[(.19,.55)]}
        for x,y in spots[i]:
            dy=(v-y)/(.081 if i in (5,7) else .044)
            dx=(s-x)/(.021 if i==7 else .0125)
            dist=abs(dx)+abs(dy) if i==7 else (dx+.47*dy)**2+dy**2
            layer(accent,(1-dist)*9)
    if i in (3,5):
        x=s/.019
        layer('422233',(.552+.012*x*x-v)*320*clip((v-.45-.083*x*x)*260))
        layer('FF7A76',(1-x*x-((v-.464)/.054)**2)*13*clip((v-.45-.083*x*x)*260))
    layer('FF988E',.8*clip((1.2-((s-.098)/.022)**2-((v-.487)/.069)**2)*2.3))
    raw=b''.join(b'\0'+row.tobytes() for row in np.rint(color).astype(np.uint8))
    def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    path=out/'Albedo.png'
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))
    img=bpy.data.images.load(str(path),check_existing=False)
    img.pack()
    return img

def sculpt(i,uid,col,body,out):
    p.ID=col.name=uid
    _,_,_,foot,*horn=palettes[i].split()
    def finish(mat,name,rough,coat):
        mat.name=uid+'_'+name
        sh=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        for k,val in [('Roughness',rough),('Coat Weight',coat),('Coat Roughness',.18),('Thin Film Thickness',0)]:
            sh.inputs[k].default_value=val
        return sh
    mat=body.data.materials[0]
    finish(mat,'Porcelain', [.0,.68,.64,.74,.57,.49,.4,.38][i],.29 if i>=6 else .08)
    next(n for n in mat.node_tree.nodes if n.type=='TEX_IMAGE').image=paint(i,out)
    ink=bpy.data.objects['CIN-008_mouth'].data.materials[0]
    if i==7:
        ink=ink.copy()
        shader=finish(ink,'DeepInk',.52,.04)
        shader.inputs['Base Color'].default_value=(*p.hex_to_linear('#2D192A'),1)
        bpy.data.objects['CIN-008_mouth'].data.materials[0]=ink
    for o in list(col.objects):
        if any(k in o.name for k in ('_horn_','_tail','_crest','_eye_')) and o.type=='MESH' or (i in (3,5) and '_mouth' in o.name):
            bpy.data.objects.remove(o,do_unlink=True)
            continue
        o.name=o.name.replace('CIN-008',uid)
        if o.type=='MESH': o.data.name=o.name
        if '_foot_' in o.name:
            finish(o.data.materials[0],'Pads',.57,.11).inputs['Base Color'].default_value=(*p.hex_to_linear('#'+foot),1)
    if i!=2:
        from mathutils import Matrix, Vector
        for eye in g.append_signature_eyes(uid,body,col,scale=.46,eye_x=.088,eye_z=.308,yaw_deg=-16):
            # The hearth dome slopes more steeply than the Puddlim head.
            center=sum((v.co for v in eye.data.vertices),Vector())/len(eye.data.vertices)
            normal=g.body_bvh(body).find_nearest(center)[1]
            rot=Matrix.Rotation(-.36,3,'X')
            for vertex in eye.data.vertices:
                vertex.co=center+rot@Matrix.Diagonal((1.12,1,.83))@(vertex.co-center)+normal*.004
    if i in (2,4):
        bvh=g.body_bvh(body)
        for sign,label in [(-1,'l'),(1,'r')]:
            pts=[]
            for t in np.linspace(-1,1,11):
                z=.308+.017*(1-t*t) if i==2 else .324+.009*t
                pts.append(g.project_onto_front(bvh,sign*(.088+t*.022),z,.002))
            g.build_swept_tube(uid+('_eye_' if i==2 else '_brow_')+label,pts,.006,col,ink,n_ring=10)
    enamel,sh=p.material('Crest Pearl','Color')
    sh=finish(enamel,'Thermal',.25 if i>=6 else .41 if i==5 else .57,.6 if i>=6 else .16)
    sh.inputs['Transmission Weight'].default_value=.14 if i==6 else 0
    def tube(name,path,colors=horn,rings=16,facet=False):
        obj=p.swept(name,path,col,enamel,['#'+c for c in colors],rings)
        if facet:
            for poly in obj.data.polygons: poly.use_smooth=False
        return obj
    for sign,label in [(-1,'l'),(1,'r')]:
        path={
            1:[(.156,-.043,.408,.057),(.178,-.048,.471,.065),(.195,-.043,.524,.049),(.201,-.037,.566,.009)],
            2:[(.144,-.064,.406,.043),(.161,-.068,.45,.058),(.168,-.065,.487,.039)],
            3:[(.211,-.11,.35,.037),(.224,-.116,.386,.044),(.235,-.12,.398,.036)],
            4:[(.143,-.09,.41,.069),(.172,-.096,.466,.073),(.195,-.081,.518,.049)],
            5:[(.14,-.066,.412,.053),(.168,-.073,.469,.079),(.203,-.071,.515,.058),(.256,-.066,.556,.01)],
            6:[(.145,-.094,.404,.041),(.172,-.113,.463,.063),(.205,-.092,.511,.049),(.212,-.04,.555,.028),(.204,-.028,.594,.007)],
            7:[(.15,-.078,.41,.047),(.193,-.09,.465,.073),(.21,-.071,.523,.054),(.202,-.036,.565,.032),(.17,-.006,.586,.008)]
        }[i]
        tube('horn_'+label,[(sign*x,y,z,w) for x,y,z,w in path],rings=7 if i in (1,4) else 18,facet=i==4)
    if i==1: return
    if i==2:
        tube('tail',[(0,.21,.21,.039),(.072,.32,.264,.052),(.127,.411,.326,.068),(.124,.415,.419,.063),(.096,.346,.466,.054),(.081,.293,.425,.044),(.094,.321,.383,.032)],['CF8756','FFCD8F','FFE4B4'])
    if i==3:
        smoke=['90849B','C4B5CF','D7C8DF']
        tube('crest_cloud',[(-.009,.052,.473,.073),(.087,.016,.53,.084),(.104,-.059,.563,.062),(.006,-.103,.554,.066),(-.115,-.128,.598,.065),(-.146,-.156,.522,.046),(-.081,-.187,.503,.038),(-.067,-.197,.542,.02)],smoke)
        tube('crest_roll',[(-.096,.02,.477,.062),(-.071,.036,.569,.076),(-.013,.03,.612,.058),(.034,.006,.593,.045)],smoke)
        for j,(x,y,z) in enumerate([(.111,.383,.297),(.042,.389,.365),(.16,.405,.36)]):
            tube('tail_'+str(j),[(.024+.027*j,.21,.213+.016*j,.042),(x*.8,y-.05,z-.038,.078),(x,y,z,.065)],smoke,12)
    if i==4:
        tube('tail',[(0,.222,.216,.039),(.084,.328,.268,.067),(.14,.396,.343,.082),(.17,.442,.406,.035)],['B96364','F18F76','FFB89B'])
    if i==5:
        tube('crest', [(-.07,-.046,.44,.06),(-.05,-.04,.519,.088),(.007,-.018,.578,.068),(.064,.006,.623,.012)])
    if i==6:
        frost=['8690EB','C7CAFF','F6DEFF']
        tube('crest',[(-.064,-.032,.456,.061),(-.053,-.036,.542,.079),(.01,.002,.577,.063),(.083,.037,.597,.039),(.111,.054,.656,.007)],frost)
        tube('crest_wisp',[(.013,-.115,.46,.035),(.047,-.094,.519,.042),(.096,-.057,.553,.032),(.139,-.009,.595,.008)],frost)
    if i==7:
        stone=['433345','715C7A','A58CAB']
        for j in range(3):
            x=-.087+j*.063
            tube('crest_'+str(j),[(x,-.089,.435,.051),(x+.018,-.054,.512,.061),(x+.048,.018,.561-j*.011,.056),(x+.068,.076,.584-j*.013,.037)],stone,7,True)
    if i>=5:
        colors={5:horn,6:['7195EB','92ECFF','C681F4'],7:['D67550','513649','846680']}[i]
        tube('tail',[(.01,.224,.194,.039),(.091,.326,.247,.048),(.147,.394,.318,.079),(.164,.413,.378,.061),(.183,.446,.443,.009)],colors)
        if i==6:
            tube('tail_wisp',[(.089,.312,.273,.039),(.14,.359,.346,.054),(.166,.399,.396,.025),(.149,.409,.479,.006)],frost)
