paws('AFB766','DEE19F')
for s in [-1,1]:
    blade=loft('ear_blade_'+str(s),[(s*x,y,z,w,d) for x,y,z,w,d in [
        (102,24,418,0,0),(131,18,471,77,40),(157,14,531,121,58),(190,15,611,145,65),
        (225,20,697,124,54),(246,24,745,87,42),(256,26,769,51,27),(260,27,779,0,0)]],
        'BDCC60',28,3,warp=lambda p,t,u,v,y:p+y*(21*u*u*sin(pi*t)))
    mapped(blade)
for j,(end,width) in enumerate([((-227,347,346),60),((-289,384,216),68),((-222,353,103),55)]):
    lobe('fan_leaf_'+str(j),(-115,190,186),end,width,38,lambda t,*_:mix('869738','B2C950',t),axis=(-.41,-.91,0),skew=.65)
