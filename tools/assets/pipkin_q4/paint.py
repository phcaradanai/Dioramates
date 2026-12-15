"""Run with host Python for a single plate, after exporting the approved UV mesh once."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from gen_pip009_q4_textures import composite_mask_u8,hex_to_srgb_u8 as rgb,flower5_masks,star5_mask
i=int(sys.argv[1])
assert 1<=i<=8
if i and b'"modelFreeze"' in (Path(__file__).resolve().parents[3]/'reports/art-production/pipkin-q4-approval-registry.json').read_bytes():
    raise RuntimeError('Pipkin Q4 is frozen. Author a separate revision.')
d=np.load('tmp/pipkin_q4.npz')
x,y,z=[d['pos_'+k] for k in 'xyz']
# Fill unoccupied UV gutters from the nearest covered texel on the same
# latitude before painting. The Q4 back seam has staggered triangle edges.
mask=d['covered']
for row in range(len(mask)):
    ok=np.flatnonzero(mask[row])
    if not ok.size:continue
    gap=np.flatnonzero(~mask[row])
    for channel in (x,y,z):
        channel[row,gap]=np.interp(gap,ok,channel[row,ok])
front=y<-.14
u=-.302*np.arctan2(y,-x)
C=['','FFD6B4','CB9072','FFBEA4','D4DDA7','FFBED4','EDEAF8','FFDB8B','D7C3F8'][i]
base=Image.new('RGB',(2048,2048),'#'+C)
def dab(mask,c,alpha=1,blur=2):
    global base
    base=composite_mask_u8(base,mask,rgb(c),alpha,blur)
def oval(a,b,w,h):
    return (a/w)**2+(b/h)**2<=1
def dot(a,b,w,h,c):
    dab(oval(u-a,z-b,w,h),c)
def emblem(a,b,w,h,draw,c):
    stamp=Image.new('L',(400,400))
    draw(ImageDraw.Draw(stamp))
    s=np.asarray(stamp)
    dab(s[np.clip(((b-z)*200/h+200).astype(int),0,399),np.clip(((u-a)*200/w+200).astype(int),0,399)]/255,c)
if i==2:
    dab(oval(u-.116,z-.121,.087,.106),'A76B50')
    dab((abs(x-.053*np.sin(18*z-4))<.176*np.sqrt(np.clip(1-((z-.135)/.265)**2,0,1)))*front,'FFE0BD',1,4)
    dab(oval(x-.163,z-.333,.073,.085)*front,'B97959')
if i==3:
    dab(np.clip((.24-z)*2,0,.35),'FF9578')
if i==4:
    dab(oval(u-.081,z-.147,.067,.076)|oval(u-.177,z-.095,.078,.073)|oval(u-.127,z-.064,.082,.082),'A3B153')
    dot(.169,.226,.029,.027,'A7B952')
if i==5:
    for a,b,w,h in [(.09,.101,.038,.047),(.159,.103,.045,.049),(.122,.167,.029,.033),(.209,.15,.022,.024)]:
        dot(a,b,w,h,'E498C1')
if i==6:
    dab(np.clip((-x-.09)*3,0,.6),'CFD9F8')
    def frost(p):
        for t in np.arange(6)*np.pi/3:
            def pt(r,l=0):return (200+r*np.sin(t)+l*np.cos(t),200+r*np.cos(t)-l*np.sin(t))
            for end,start in [(pt(172),pt(0)),(pt(137,49),pt(84)),(pt(137,-49),pt(84))]:
                p.line([end,start],255,30)
                a,b=end
                p.ellipse((a-15,b-15,a+15,b+15),255)
    emblem(.14,.195,.084,.084,frost,'93BFEF')
    for a,b,w in [(.078,.28,.016),(.19,.283,.012),(.235,.155,.021)]:
        dab(star5_mask(u-a,z-b,w,w*.72,10),'FFFFFF')
if i==7:
    def cell(p):
        p.regular_polygon((200,200,190),6,rotation=15,fill=255)
    for a,b in [(.092,.153),(.154,.214),(.184,.126)]:
        emblem(a,b,.050,.047,cell,'EDA13D')
if i==8:
    dab(np.clip((x+.21)*1.7,0,.9),'F5D6EC')
    for a,b,w,rot,c in [(.151,.188,.056,-10,'FFF0BB'),(.214,.13,.027,3,'FFF0BC'),(.17,.288,.028,4,'C0A2EB'),(.108,.293,.029,-7,'FFF3CD')]:
        dab(star5_mask(u-a,z-b,w,w*.58,rot),c,1,3)
    for a,b,r in [(.094,.117,.007),(.202,.239,.004),(.085,.231,.005)]:dot(a,b,r,r,'FFF5ED')
belly=['','FFF0D8','FFF3DA','FFF0D9','FFF6D7','FFEAE8','FFFCF9','FFF3D7','FFF0F4'][i]
dab(oval(x,z-.104,.158,.112)*np.clip((-y-.091)/.06,0,1),belly,.98,6)
if i==5:
    outer,inner=flower5_masks(x,.123-z,.032,.023,.03)
    dab(outer*front,'FF98B6')
    dab(inner*front,'FF7499',.55)
    dab(oval(x,z-.123,.011,.011)*front,'FFF9E5')
if i==3:
    a=(abs(x)-.184)/.037
    b=(z-.211)/.031
    dab((((a*a+b*b-1)**3-a*a*b**3)<0)*front,'FF7771',.93,5)
else:
    dab(oval(abs(x)-.182,z-.241,.045,.034)*front,'FF8F8B' if i<8 else 'F391BC',.82,26)
out=Path('assets/creature/materials/textures/pipkin')/f'pip{i:03}-q4'
out.mkdir(exist_ok=True)
if i in (1,2,4):
    m=Image.new('L',(1024,1024))
    brush=ImageDraw.Draw(m)
    if i in (1,2):
        brush.ellipse((420,233,604,832),255)
        outer,inner=('FFD8B9','FF9B8F') if i==1 else ('CF9271','FFBAA9')
    else:
        outer,inner='ABBF67','FFF0A1'
        for a,b in [((512,800),(512,248)),((512,645),(401,536)),((512,645),(623,532)),((512,461),(423,342)),((512,461),(601,339))]:
            brush.line([a,b],255,19)
            for j,k in [a,b]:brush.ellipse((j-10,k-10,j+10,k+10),255)
    Image.composite(Image.new('RGB',m.size,'#'+inner),Image.new('RGB',m.size,'#'+outer),m.filter(ImageFilter.GaussianBlur(2))).save(out/'Ear.png')
base.save(out/f'T_Pipkin_PIP-{i:03}-Q4_BaseColor.png')
