"""Proofs assembled from untouched outputs. Desktop panels use 1:1 pixels."""
from PIL import Image,ImageDraw,ImageFont,ImageOps
from pathlib import Path
import json,os
O=Path('reports/art-production/pipkin-q4-candidates')
I=Image.open('assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png').convert('RGB')
crop=json.loads((O/'reference-profiles.json').read_text())
V=list(json.loads(Path('content/creatures/families.json').read_text())['families']['pipkin']['variants'].values())
ink='#48302F';soft='#795859';paper='#FFF9F2';warm='#F6EAE2';rule='#D5BCAD'
def font(sz,f='segoeui'):
    return ImageFont.truetype(str(Path(os.environ['WINDIR'])/'Fonts'/(f+'.ttf')),sz)
def page(w,h,c=paper):
    global a,p
    a=Image.new('RGB',(w,h),c);p=ImageDraw.Draw(a)
def txt(x,y,t,sz,f='segoeui',c=ink,anchor='lm'):
    p.text((x,y),t,font=font(sz,f),fill=c,anchor=anchor)
def line(x,y,w):p.line((x,y,x+w,y),rule,2)
def pic(im,x,y,size=None):
    if not isinstance(im,Image.Image):im=Image.open(im)
    if size:im=ImageOps.contain(im,(size,size),Image.Resampling.LANCZOS)
    a.paste(im,(int(x-im.width/2),int(y-im.height/2)))
def save(f):a.save(O/f)
def label(v):
    return v['id']+'    /    '+v['rarity'].upper()
def marker(x,y,c):
    p.ellipse((x-7,y-8,x+7,y+8),c)
    p.ellipse((x-6,y-15,x-1,y-4),c)
    p.ellipse((x+1,y-15,x+6,y-4),c)
colors=dict(common='#B77952',uncommon='#6B843F',rare='#5276A3',epic='#8D64B0',legendary='#B47D1D')
page(1500,1810,warm)
txt(75,61,'D I O R A M A T E S     /     C O L L E C T O R   S E R I E S',21,'segoeuib',soft)
txt(1425,61,'BODY FORM    02',21,'segoeuib',soft,'rm')
txt(70,147,'The Pipkin Family',77,'georgiab')
txt(1425,151,'Q4    /    THREE.JS     ·     09 FORMS',23,'segoeuib',soft,'rm')
line(75,223,1350)
for j,v in enumerate(V):
    x=287+(j%3)*463;y=430+(j//3)*488
    pic(O/v['id']/'runtime.png',x,y,395)
    txt(x,y+211,v['label'],35,'georgiab',ink,'mm')
    marker(x-111,y+260,colors[v['rarity']])
    txt(x-88,y+258,label(v),18,'segoeuib',soft)
line(75,1715,1350)
txt(75,1760,'PIP-001 to 008    /    Provisional candidates',22,'segoeui',soft)
txt(1425,1760,'PIP-009    /    Approved Golden Base',22,'segoeui',soft,'rm')
save('Pipkin-Collection.png')
page(1470,1470,warm)
for j,i in enumerate([6,2,8,4,9,1,3,7,5]):
    pic(O/V[i-1]['id']/'runtime.png',255+j%3*480,255+j//3*480,438)
save('Pipkin-Blind.png')
page(1480,920,warm)
txt(45,48,'Desktop readability',39,'georgiab')
txt(1435,52,'WEBGL 2    /    1 IMAGE PIXEL = 1 OUTPUT PIXEL',17,'segoeuib',soft,'rm')
for j in range(3):
    for k,v in enumerate(V[j*3:j*3+3]):
        x=263+477*k;y=110+266*j
        line(x-218,y,436)
        txt(x-210,y+32,v['label'],22,'segoeuib')
        txt(x+210,y+32,v['id'],16,'segoeuib',soft,'rm')
        for r,sz in enumerate([128,96,64]):
            cx=x+[ -130,39,170 ][r]
            pic(O/v['id']/(str(sz)+'.png'),cx,y+207-sz/2)
            txt(cx,y+228,str(sz)+' px',16,'segoeui',soft,'mm')
save('Pipkin-Desktop.png')
for j,v in enumerate(V[:8]):
    key=v['id'];d=O/key
    page(1800,1140)
    txt(52,65,v['label'],54,'georgiab')
    txt(1748,65,label(v)+'     /     Q4     ·     PROVISIONAL',23,'segoeuib',soft,'rm')
    line(52,121,1696)
    for k,(t,im) in enumerate([('Catalog',I.crop(crop[key]['catalogCrop'])),('R2',Path('assets/creature/collection-boards/pipkin/r2/raw')/(key+'_r2.png')),('Q4   /   Cycles',d/'three-quarter.png'),('Q4   /   Three.js',d/'runtime.png'),('Front',d/'front.png'),('Face',d/'detail.png'),('Reverse',d/'reverse.png')]):
        x=255+k%4*430;y=181+k//4*486
        txt(x-195,y-12,t,23,'segoeuib',soft)
        pic(im,x,y+219,401)
    txt(1350,655,'Desktop sizes',23,'segoeuib',soft)
    for r,sz in enumerate([128,96,64]):
        pic(d/(str(sz)+'.png'),1460,[765,905,1016][r])
        txt(1590,[765,905,1016][r],str(sz)+' px',21,'segoeuib')
    save(key+'/comparison.png')
