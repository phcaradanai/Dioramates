lids()
paws('C8C6E8','F8F8FF')
for s,side in [(-1,'l'),(1,'r')]:
    o=D.objects['PIP-009-Q4_ear_'+side]
    for vtx in o.data.vertices:
        p=vtx.co
        p.x=p.x*.80-s*.024*p.z
        p.z=p.z*1.06+.036*max(0,(p.z-.21)/.09)**2
    o.location.z+=.036
    o.data.update()
    def frost(j,p):
        return mix(mix('F1D9FF','B7A4FA',p.z/.16),'36AEFF',(p.z-.083)/.145)
    paint(o,frost)
for j,(x,y,z,r) in enumerate([(-198,259,249,65),(-203,266,148,61),(-235,278,199,65),(-146,298,195,60)]):
    lobe('powder_'+str(j),(x,y,z-r),(x,y,z+r),r,r*.98,lambda t,*_:mix('D6D6F4','FFFFFF',t),n=16)
