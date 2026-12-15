paws('D78CAA','FFB7C9')
B.data.objects.remove(mouth,do_unlink=True)
def lip(p,t,u,v,Y):
    p.z+=8*(p.x/34)**2
    p.y=surf(p.x/1000,p.z/1000)*1000+v*8*sin(t*pi)**.4-2
    return p
loft('laugh',[(0,0,226,0,0),(0,0,231,19,5),(0,0,248,31,7),(0,0,271,34,8),(0,0,276,29,4),(0,0,277,0,0)],
     lambda t,u,v,p:mix('FF796C','722429',(p.z-246+u*u*9)/5),24,3,warp=lip)
for s in [-1,1]:
    def shade(t,u,v,p):
        return mix(mix('FF9ABA','FFE3EA',t),'E85B89',max(0,-v-.32)*1.48*sin(t*pi))
    def scoop(p,t,u,v,Y):
        return p+Y*((1-u*u)*max(0,-v)*sin(t*pi)*76)
    loft('petal_ear_'+str(s),[(s*x,y,z,w,d) for x,y,z,w,d in [
        (110,8,430,0,0),(132,7,479,71,37),(151,10,550,107,60),
        (172,18,625,113,65),(209,23,684,83,57),(270,25,704,50,44),
        (331,24,689,31,36),(363,21,661,20,24),(374,18,641,12,15),(379,16,633,0,0)]],
        shade,24,3,warp=scoop)
    lobe('sepal_'+str(s),(s*116,-80,495),(s*296,-110,442),42,24,lambda t,*_:mix('8FA742','D0DE7E',t),skew=.28)
# Petal rosette in a plane turned towards the flank.
A=V((-254,234,205))
for j in range(7):
    a=2*pi*j/7
    Z=A+V((-46*sin(a),102*sin(a),112*cos(a)))
    lobe('rosette_'+str(j),A+V((45,-15,0)),Z,43,38,lambda t,*_:mix('D85A8B','FF9CB4',t),(-.92,-.40,0),n=12,skew=.6)
lobe('heart_of_bloom',(-170,246,201),(-325,207,209),57,58,'FFBDCD',(0,0,1))
