paws('E9AC47','FFDB89')
glaze=finish('Nectar',.21,.76,.04)
resin=finish('Honey',.12,.95,.32)
for s in (-1,1):
    def drip(p,t,u,v,Y):
        f=math.exp(-((u*s-.47)/.42)**2)
        p.z+=(7-52*f+9*sin(u*6))*max(0,min(1,(p.z-477)/199,(772-p.z)/96))
        return p
    def nectar(t,u,v,p):
        return mix('FFD983','FFCE5A',t) if t<.625 else mix('FFAA08','FFC235',(t-.625)*3)
    o=loft('ear_honey_'+str(s),[(s*x,y,z,w,d) for x,y,z,w,d in [
        (112,14,415,0,0),(131,12,467,75,49),(158,14,541,113,64),(179,14,597,125,72),
        (191,12,639,128,73),(198,11,676,120,69),(204,11,718,98,60),(208,11,754,61,39),(209,11,772,0,0)]],nectar,32,3,warp=drip)
    o.data.materials.append(glaze)
    for f in o.data.polygons:
        if min(o.data.uv_layers.active.data[j].uv.y for j in f.loop_indices)>.616:
            f.material_index=1
lobe('tail_nectar',(-247,286,133),(-254,308,326),105,96,lambda t,*_:mix('FFCF26','F29318',t),mat=resin,n=24)
lobe('tail_drop',(-151,232,103),(-204,288,211),60,57,'FFC028',mat=glaze,n=20)
