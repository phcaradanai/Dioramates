"""Noctule Q4 shapes and sRGB surface masks. Coordinates in metres, front at -Y."""
import numpy as np
from cloud import closed_rings,pack_rgb

# Zenith, belly, feet, ear lining, cheek and wing. Derived from individual catalog cells.
colors=['',
 'E2CDFB C1AAE6 B7A1DF FFAFA7 FF989D 88E2D5',
 'F2C1C7 E3A2B3 D18EA7 F1919D FF989E C4A3D7',
 'FFEDCE F0CEA9 E8BD94 F6AD9E FFA096 BF8C6A',
 'DAE2BC C2C699 B8BF91 F5AC9B FF9896 F7DBAC',
 'AD8FC1 806392 795282 F498AC FFA0AE BE789A',
 'BCCFF8 9AA8E5 99A5E1 FFCDE5 FF94AF 84CED3',
 '777394 4F496B 464064 F5C679 FF9887 8061A8',
 '64567D 423551 40344E 91B6FA F89ADC 8DCBEB']

def angles(u,v,pixels=False):
    # Shared chart for vertices and texture pixel centers.
    a=((np.arange(u)+(.5 if pixels else 0))/u-.5)*2*np.pi
    b=(.5-(np.arange(v)+.5)/v if pixels else np.linspace(-.5,.5,v+1))*np.pi
    return a[None,:],b[:,None]

def position(part,i,u,v,pixels=False):
    a,b=angles(u,v,pixels)
    t=(1+np.sin(b))/2
    h=np.cos(b)
    q=np.sin(a)*h
    f=np.cos(a)*h
    if part=='body':
        # Project sphere rays onto an Lp shell: flatter face, inflated edges.
        k=4.35
        r=(abs(q)**k+abs(f)**k+abs(np.sin(b))**k)**(-1/k)
        return .243*q*r,-.212*f*r,.268+.209*np.sin(b)*r
    if part=='ear':
        height=[0,.17,.163,.152,.132,.187,.194,.183,.169][i]
        return .136+.047*t+.104*q*(1.28-.95*t),-.069-.053*f,.417+height*t
    if part=='fold':
        return .128+.063*t+.096*q*(1.18-.52*t),-.079-.094*t-.045*f,.555-.116*t+.049*f
    if part in ('upper','lower'):
        upper=part=='upper'
        length=(.224 if upper else .165) if i==4 else (.237 if upper else .167)
        tilt=(.153 if upper else -.055) if i==4 else (.141 if upper else -.036)
        radius=(.094 if upper else .064) if i==4 else (.079 if upper else .059)
        return .187+length*t-tilt*q*.24,-.016+.048*t-.047*f+(.018 if upper else 0),.264+tilt*t+radius*q
    span=[0,.211,.179,.219,0,.233,.203,.252,0][i]
    x=.185+span*t
    y=-.021+.049*t-.059*f*(1.12-.39*t)
    if i in (5,7):
        # Bat membrane with round high arc and two scooped lower scallops.
        peak=.305+.129*h-.078*t
        low=.305-.078*t-h*(.045+.053*np.cos((t-.19)*4.65*np.pi))
    else:
        lobes=2 if i in (2,6) else 3
        peak=.277+.136*h-.018*t
        low=.277-.018*t-h*(.053+.025*np.cos((t-.21)*lobes*1.94*np.pi))
        if i==2: peak-=.036*t; low-=.036*t
        if i==6: peak+=.018*t; low+=.018*t
    return x,y,low+(peak-low)*(.5+.5*np.sin(a))

def surface(col,uid,part,i,mat,side=1):
    u,v={'body':(60,32),'ear':(24,15),'fold':(24,15),'wing':(20,29)}.get(part,(18,18))
    x,y,z=position(part,i,u,v)
    name=uid+'_'+('wing_' if part in ('lower','upper') else '')+part
    if part!='body': name+='_l' if side==-1 else '_r'
    obj=closed_rings(name,col,np.stack(np.broadcast_arrays(side*x,y,z),axis=-1))
    obj.data.materials.append(mat)
    return obj

def paint(i,part,path):
    top,base,feet,lining,cheek,wing=colors[i].split()
    n=1024 if part=='body' else 512
    a,b=angles(n,n,True)
    t=(1+np.sin(b))/2
    x,y,z=position(part,i,n,n,True)
    front=np.cos(a)>0
    clip=lambda x:np.clip(x,0,1)
    rgb=lambda s:np.array(list(bytes.fromhex(s)),float)
    c=np.zeros((n,n,3))+rgb(base)
    def layer(color,mask):
        c[:]+=(rgb(color)-c)*clip(mask)[...,None]
    def oval(color,px,pz,w,h,opacity=1):
        layer(color,opacity*front*clip((1-((x-px)/w)**2-((z-pz)/h)**2)*9))
    def moon(cx,cz,r,hue,cut):
        d=np.hypot(x-cx,z-cz)
        inset=np.hypot(x-cx-cut*r,z-cz-.19*r)
        layer(hue,front*clip((r-d)*900)*clip((inset-r*.86)*900))
    if part=='body':
        layer(top,.15+.84*t)
        if i>=5:
            layer('B098C8' if i!=6 else 'D1CEFF',front*np.exp(-(x/.168)**4-((z-.279)/.106)**2)*(.32 if i>=7 else .17))
        if i==2: moon(.167,.235,.049,'FFEDC1',.56)
        if i==3:
            for px,py,r in [(.042,.465,.038),(.119,.415,.047),(.206,.174,.025),(.17,.14,.019)]:
                oval('C89471',px,py,r,r*.85,.83)
        if i==4:
            for j in [-1,0,1]: oval('FFEDC6',.073*j,.079-.012*abs(j),.077,.071)
        if i==5:
            X=x/.048
            Z=(z-.152)/.043
            layer('FFAAC0',front*clip(((X*X+Z*Z-1)**3-X*X*Z**3)*-650))
        if i==6:
            for j in range(3):
                d=np.hypot(x,(z-.105)*1.23)
                layer('FFF6DA',front*clip((.007-abs(d-.029-.026*j))*650)*clip((z-.11-abs(x)*.17)*400))
        if i==7: moon(0,.162,.06,'FFD587',-.27)
        if i in (7,8):
            for px,pz,r in ([(.21,.156,.03)] if i==7 else [(0,.391,.043),(.203,.174,.029),(.151,.135,.019)]):
                layer('FFE4A3',front*clip((1-(abs(x-px)/r)**.62-(abs(z-pz)/(r*1.17))**.62)*22))
        for sign in (-1,1):
            if i==2 and sign==1: continue
            oval(cheek,sign*.139,.249,.042,.036,.86)
        if i in (3,5,8):
            X=x/(.041 if i==5 else .032)
            mask=front*clip((.285+.006*X**2-z)*1100)*clip((z-.248-.042*X**2)*1100)
            layer('32172D',mask)
            layer('FF92A1',mask*clip((.27-.009*X**2-z)*1200))
            if i==5:
                layer('FFF9EA',front*clip((.009-abs(abs(x)-.027)-abs(z-.284)*.47)*1800)*(z<=.284))
        if i==6:
            oval('482639',0,.267,.017,.019)
            oval('FC9B94',0,.26,.011,.008)
    elif part in ('ear','fold'):
        layer(top,.28+.68*t)
        if part=='ear':
            shape=(np.sin(a)/.69)**2+((t-.50)/.285)**2
            layer(lining,front*clip((1-shape)*10))
            if i==6: layer('B593D6',front*clip((.51-shape)*17)*clip((shape-.13)*25))
            if i in (7,8): layer('B994E8',front*clip((1-shape)*8)*clip((t-.5)*2))
    else:
        layer(wing,np.ones_like(t))
        layer('FFFFFF',.19*t)
        if i==4:
            if part=='upper':
                oval('E39794',.317,.355,.065,.063)
                oval('FFDD83',.323,.359,.033,.034)
            else: oval('DF9993',.287,.232,.03,.029)
        if i in (5,7):
            layer('593964' if i==5 else 'B85CCC',clip((z-.315)*13) if i==5 else t**3*.73)
            if i==7: moon(.293,.327,.052,'FFDC8B',-.55)
        if i==6:
            for px in (.316,.37):
                d=np.hypot(x-px,z-.303)
                layer('F5F4FF',front*(x>px-.01)*clip((.007-abs(d-.044))*630))
        if i==8:
            layer('6B8BD5',.67*(1-t))
            layer('EE9BFA',t**1.7)
            layer('A3F8ED',.47*clip(1-abs(t-.36)*3))
            layer('FFF0FF',.64*clip((abs(np.sin(a))-.978)*55))
            for band in (-.67,.0,.65):
                layer('F8EEFF',.47*clip((.068-abs(np.sin(a)-band*t**.44))*24))
    return pack_rgb(c,path)
