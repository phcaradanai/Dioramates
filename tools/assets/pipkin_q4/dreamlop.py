lids()
for j,o in enumerate(feet):
    paint(o,lambda k,p:mix(['DFA6D3','9E92C6'][j],['FFD3EF','CCC4F3'][j],p.z*10))
silk=finish('CloudPearl',.46,.24)
for s in (-1,1):
    def moon(t,u,v,p):
        c=mix('F7CAE6','BDA3EB',(p.z-476)/244)
        return mix(c,'FFE0AC',(t-.67)*3.8)
    # Both curls turn to the viewer's right. The near one opens inward.
    x=-157 if s<0 else 187
    loft('ear_crescent_'+str(s),[(x+dx,y,z,w,d) for dx,y,z,w,d in [
        (28,15,426,0,0),(4,15,484,85,62),(-32,16,545,113,77),(-68,13,610,107,81),
        (-77,8,670,76,64),(-51,0,724,57,52),(3,-5,750,42,41),(57,-8,747,26,29),
        (89,-10,719,17,21),(98,-12,702,12,13),(100,-12,695,0,0)]],moon,24,3,mat=silk)
# Tightening spiral on a banked axis. Roll the centre outwards to catch a highlight.
A=V((-253,283,207));U=V((.866,-.5,0));N=V((-.5,-.866,0))
lobe('tail_cloud',(-141,178,202),(-332,367,205),111,112,lambda t,*_:mix('B297DA','ECC5F3',t),axis=(0,0,1),mat=silk,n=20)
knots=[]
for j in range(45):
    t=j/44;a=pi*(-.31+2.51*t);r=89-82*t
    p=A+U*(r*cos(a))+V((0,0,r*sin(a)))+N*(48+69*t)
    w=(38-18*t)*min(1,t*14,(1-t)*16)
    knots.append((*p,w,w))
loft('tail_swirl',knots,lambda t,*_:mix('F6CFF7','AF8CDE',t),12,1,mat=silk,axis=N)
