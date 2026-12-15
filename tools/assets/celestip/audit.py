"""Read the approved material graphs without saving either scene."""
import bpy,json
data={}
for m in bpy.data.materials:
    if not m.node_tree or not any(n.type=='BSDF_PRINCIPLED' and n.inputs['Transmission Weight'].default_value>.1 for n in m.node_tree.nodes):continue
    graph={}
    for n in m.node_tree.nodes:
        sockets={}
        for i,s in enumerate(n.inputs):
            if not s.enabled:continue
            if s.is_linked:v=s.links[0].from_node.name+'.'+s.links[0].from_socket.name
            elif hasattr(s,'default_value'):
                v=s.default_value
                if hasattr(v,'__iter__'):v=list(v)
            else:continue
            sockets[str(i)+' '+s.name]=v
        graph[n.name]=[n.type,getattr(n,'layer_name',''),getattr(n,'attribute_name',''),sockets]
    data[m.name]=graph
print('@@JSON@@'+json.dumps(data,default=str))
