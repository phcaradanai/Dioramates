"""Azimuth/latitude UVs on a single smooth union of Nimbus billows."""
import math, struct, zlib
import bpy,bmesh
import numpy as np
from mathutils import Vector
import golden_base as g

# Smooth signed distances in metres. Ray intersections share a single pair of poles.
def cloud(name,col):
    lobes=[(0,-.018,.214,.222,.247,.175),(0,.002,.338,.186,.20,.184)]
    for sign in (-1,1):
        lobes.extend([(sign*.19,.005,.268,.143,.177,.136),
                      (sign*.269,.008,.168,.122,.153,.11)])
    u,v=72,36
    a=np.linspace(-math.pi,math.pi,u,endpoint=False)[None,:]
    b=np.linspace(-math.pi/2,math.pi/2,v+1)[:,None]
    rays=np.stack(np.broadcast_arrays(np.sin(a)*np.cos(b),-np.cos(a)*np.cos(b),np.sin(b)),axis=-1)
    orig=np.array([0,0,.229])
    lo=np.zeros((v+1,u,1))
    hi=lo+.48
    for _ in range(22):
        radius=(lo+hi)/2
        pos=orig+rays*radius
        dist=1
        for *center,rx,ry,rz in lobes:
            d=(np.linalg.norm((pos-center)/(rx,ry,rz),axis=2,keepdims=True)-1)*min(rx,ry,rz)
            dist=np.minimum(d,dist)-np.maximum(.024-abs(d-dist),0)**2/(4*.024)
        lo,hi=np.where(dist<0,radius,lo),np.where(dist>=0,radius,hi)
    return closed_rings(name,col,pos,3)


def closed_rings(name,col,pos,relax=0):
    """One UV chart with welded poles and a duplicated texture seam only."""
    v,u=pos.shape[0]-1,pos.shape[1]
    verts=[pos[0,0],*pos[1:-1].reshape(-1,3),pos[-1,0]]
    def index(j,k):
        return 0 if k==0 else len(verts)-1 if k==v else 1+(k-1)*u+j%u
    faces,tex=[],[]
    for k in range(v):
        for j in range(u):
            coords=[(j,k),(j+1,k),(j+1,k+1),(j,k+1)]
            if k==0: coords.pop(0)
            if k==v-1: coords.pop()
            faces.append([index(x,y) for x,y in coords])
            tex.extend([((j+.5 if y in (0,v) else x)/u,y/v) for x,y in coords])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    uv=mesh.uv_layers.new(name='Sky')
    for loop,xy in zip(uv.data,tex): loop.uv=xy
    # Relax unevenly spaced rays across the lower side valleys.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    for _ in range(relax):
        bmesh.ops.smooth_vert(bm,verts=bm.verts[:],factor=.45,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    if not relax: bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    col.objects.link(obj)
    g.smooth_shade(obj)
    return obj

# Crown, lower lobes, foot tint
sky=['','FFFEFC A5CDF4 87B7EE','C6DFFF 8EAED1 749CC7','FFD7B3 F19CA9 D9758F',
     'C2EBE6 A3D8C9 87B5E6','AAA3C2 776F91 797298','FFF3DD F2D4B0 EDBF80',
     'FFC6D4 D2C9F6 A89BE4','C0AEFA EAB3E2 CCBFEC']

def albedo(i,path):
    n=1024
    s=np.abs((np.arange(n)+.5)/n-.5)[None,:]
    v=1-(np.arange(n)[:,None]+.5)/n
    rgb=lambda h: np.array(list(bytes.fromhex(h)),float)
    clip=lambda v: np.clip(v,0,1)
    top,base,_=sky[i].split()
    c=np.zeros((n,n,3))+rgb(base)
    def layer(h,mask): c[:]+=(rgb(h)-c)*clip(mask)[...,None]
    def oval(h,x,y,w,r,alpha=1):
        layer(h,alpha*clip((1-((s-x)/w)**2-((v-y)/r)**2)*9))
    layer(top,clip((v-.16)/.65))
    def glow(h,x,y,w,r,strength):
        layer(h,strength*np.exp(-((s-x)/w)**2-((v-y)/r)**2))
    if i==1: glow('FFFDFC',0,.55,.129,.29,.82)
    if i==2:
        glow('D7E6FA',0,.45,.119,.24,.7)
        for x,y,size in [(.091,.664,.009),(.117,.643,.01)]:
            dy=(v-y)/.043
            layer('E8FAFF',.9*clip((1-((s-x+.004*dy)/(size*clip(1-.56*dy)+.0001))**2-dy**2)*10))
    if i==3: glow('FFF1CC',0,.48,.148,.303,.94)
    if i in (4,6,7,8):
        start=.091
        t=clip((s-start)/.27)
        weight=clip((s-start)*25)*clip((.369-s)*35)
        if i in (4,8):
            glow('BEFFEF' if i==8 else 'FAFFE6',.026,.379,.15,.234,.87)
            if i==8:
                glow('86DEFA',.106,.64,.11,.12,.63)
                glow('FFBBDC',.008,.611,.14,.094,.52)
            hue='FFF5DD'
            wave=.418+.047*np.sin(t*8-1.16)
            layer(hue,((.016 if i==8 else .032)*weight-abs(v-wave))*250)
            for a in np.linspace(0,2.55*math.pi,132):
                rad=.081*(1-a/9)
                x=.218+rad*.58*math.cos(a)
                y=.544+rad*math.sin(a)
                oval(hue,x,y,.006,.014)
            if i==4:
                layer(hue,clip((s-.10)*23)*clip((.218-s)*50)*clip((.016-abs(v-.626+.021*np.sin((s-.10)*45)))*300))
            else:
                for x,y,w in [(.133,.53,.016),(.293,.489,.01),(.152,.67,.008)]:
                    layer(hue,(1-np.sqrt(abs(s-x)/w)*.81-np.sqrt(abs(v-y)/(w*3.5))*.9)*13)
        else:
            if i==7:
                glow('FFF9B8',.06,.59,.08,.26,.88)
                glow('A3F0E0',.16,.57,.078,.3,.88)
                glow('F8F5FF',0,.38,.144,.2,.98)
            else: glow('FFFDF0',0,.58,.23,.28,.86)
            wave=.365+.188*np.sin(t*math.pi)
            for j,h in enumerate(['FBC2D9','FFF0B0','B5EADC','C8B7F1'] if i==7 else ['EFC079','FFFADE']):
                layer(h,clip((.031*weight-abs(v-wave+(.057*j-.046)*weight))*220)*(.9 if i==7 else .8))
    if i==5:
        # Angular side flash
        xs=[.118,.158,.17,.217,.196,.172,.16,.143,.118]
        ys=[.415,.55,.506,.57,.487,.46,.494,.46,.415]
        inside=np.zeros((n,n),bool)
        for a,b,x,y in zip(xs,ys,xs[1:],ys[1:]):
            inside ^= ((v>b)!=(v>y)) & (s<(x-a)*(v-b)/(y-b+.000001)+a)
        layer('FFDD81',inside)
    if i in (5,7):
        x=s/.019
        mouth=clip((.526+.017*x**3-v)*360)*clip((v-.471-.067*x*x)*350)
        layer('381D35',mouth)
        layer('FF8992',mouth*clip((.498-.025*x*x-v)*240)*clip((v-.476-.074*x*x)*280))
    oval('FF90A0',.084,.492,.021,.043,.74)
    return pack_rgb(c,path)

def pack_rgb(c,path):
    n=c.shape[0]
    def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    raw=b''.join(b'\0'+row.tobytes() for row in np.rint(c).astype(np.uint8))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))
    image=bpy.data.images.load(str(path),check_existing=False)
    image.pack()
    return image
