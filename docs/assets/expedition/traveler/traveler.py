"""Blender 4.3: blender -b --factory-startup -P traveler.py
Build a vertex-painted, skinned adventurer and two in-place cycles. Front = -Y.
"""
import bpy
from pathlib import Path
from math import sin, cos, pi, tau, copysign, atan2, acos, hypot
from mathutils import Vector, Matrix

out = Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 30
sc.frame_start, sc.frame_end = 1, 60
bpy.context.preferences.filepaths.save_version = 0
bones = {}
def bone(name, start, end, parent=None):
    bones[name] = (Vector(start), Vector(end), parent)

bone('Hips',(0,0,.68),(0,0,.78))
bone('Coat',(0,0,.78),(0,0,1.19),'Hips')
bone('Head',(0,0,1.19),(0,0,1.88),'Coat')
bone('Pack',(0,.22,.85),(0,.22,1.18),'Coat')
for s,k in [(-1,'R'),(1,'L')]:
    x = s*.148
    bone('Thigh'+k,(x,0,.68),(x,0,.41),'Hips')
    bone('Shin'+k,(x,0,.41),(x,0,.14),'Thigh'+k)
    bone('Boot'+k,(x,0,.14),(x,-.15,.14),'Shin'+k)
    bone('Arm'+k,(s*.272,0,1.08),(s*.342,0,.84),'Coat')
    bone('Sleeve'+k,(s*.342,0,.84),(s*.35,-.056,.64),'Arm'+k)

verts, faces, shades, weights = [],[],[],{}
def rgb(code):
    return tuple(((int(code[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
def signed(x,e):
    return copysign(abs(x)**e,x)
def mesh(rows,color):
    first=len(verts)
    n=len(rows[0])
    for j,row in enumerate(rows):
        for i,p in enumerate(row):
            a=first+j*n+i
            if j:
                b=first+j*n+(i+1)%n
                faces.append((a-n,b-n,b,a))
            weights.setdefault(bind,[]).append(a)
            verts.append(p)
            shades.append(rgb(color))
    faces.extend([tuple(reversed(range(first,first+n))),tuple(range(len(verts)-n,len(verts)))])
def puff(c,pos,r,angle=0,e=1,n=12,m=8,rx=0):
    rot=Matrix.Rotation(angle,3,'Y')@Matrix.Rotation(rx,3,'X')
    rows=[]
    for j in range(m+1):
        a=(j/m-.5)*(pi-.025)
        w=cos(a)**e
        rows.append([Vector(pos)+rot@Vector((r[0]*w*signed(cos(tau*i/n),e),r[1]*w*signed(sin(tau*i/n),e),r[2]*signed(sin(a),e))) for i in range(n)])
    mesh(rows,c)
def cord(c,pts,r,n=7):
    points=list(map(Vector,pts))
    rows=[]
    u=Vector((0,1,0))
    for j,p in enumerate(points):
        tangent=(points[min(j+1,len(points)-1)]-points[max(0,j-1)]).normalized()
        if abs(u.dot(tangent))>.97:
            u=tangent.orthogonal()
        v=tangent.cross(u).normalized()
        u=v.cross(tangent)
        rows.append([p+r*(cos(i*tau/n)*u+sin(i*tau/n)*v) for i in range(n)])
    mesh(rows,c)

teal,light,trim='126071','228692','103749'
leather,sole,pants='88452e','372833','263750'
cream,gold,orange,red='fff0c1','ffbc20','df7814','eb4834'
hair,skin,ink='442332','ffb785','241c30'
bind='Hips'
puff(pants,(0,0,.665),(.263,.18,.138),e=.7)
for s,k in [(-1,'R'),(1,'L')]:
    x=s*.148
    bind='Thigh'+k
    puff(pants,(x,0,.545),(.129,.143,.213),e=.8)
    bind='Shin'+k
    puff('354965',(x,0,.316),(.112,.118,.181),e=.82)
    puff(cream,(x,0,.265),(.119,.121,.043),e=.51)
    bind='Boot'+k
    puff(sole,(x,-.048,.038),(.132,.195,.038),e=.46)
    puff(leather,(x,-.048,.116),(.131,.192,.078),e=.63)
    puff('633033',(x,.008,.179),(.125,.124,.055),e=.55)
    for j in range(2):
        cord(gold,[(x-.065,-.151+.042*j,.177+.029*j),(x,-.155+.042*j,.189+.029*j),(x+.065,-.151+.042*j,.177+.029*j)],.012)
    bind='Arm'+k
    puff(light,(s*.309,0,.957),(.116,.127,.183),-s*.27,.79)
    bind='Sleeve'+k
    puff(teal,(s*.35,-.024,.778),(.109,.12,.153),rx=-.26)
    puff(trim,(s*.35,-.05,.683),(.104,.112,.05),e=.58,rx=-.24)
    puff(leather,(s*.35,-.075,.598),(.085,.096,.101))
    puff('aa5532',(s*.305,-.142,.615),(.043,.056,.055),n=8,m=5)

bind='Coat'
puff(trim,(0,0,.701),(.289,.213,.062),e=.51)
puff(teal,(0,0,.9),(.292,.218,.239),e=.61)
puff(light,(0,0,1.034),(.286,.22,.126),e=.69)
cord(cream,[(0,-.209,.713),(0,-.222,.9),(0,-.225,1.07)],.009)
for s in [-1,1]:
    cord('673433',[(s*.189,-.182,.76),(s*.176,-.214,1.003),(s*.195,-.14,1.145),(s*.189,0,1.174),(s*.19,.235,1.09)],.036)
    puff(gold,(s*.176,-.243,.925),(.04,.018,.036),e=.46,n=8,m=4)
    puff(trim,(s*.126,-.214,.79),(.065,.015,.017),-s*.58,e=.5,n=8,m=4)
puff('b72a33',(0,0,1.149),(.324,.263,.102),angle=.1,e=.75)
puff(red,(0,-.012,1.195),(.334,.272,.092),angle=-.12,e=.78)
puff(red,(-.227,-.224,1.01),(.073,.046,.179),.44,e=.62)
puff(orange,(-.28,-.225,.901),(.074,.047,.013),.44,e=.51)

bind='Pack'
puff(orange,(0,.292,.927),(.296,.156,.286),e=.48)
puff(gold,(0,.32,.954),(.285,.15,.258),e=.52)
puff('f59712',(0,.465,.852),(.219,.059,.116),e=.5)
puff('ffcf38',(0,.464,1.065),(.272,.042,.113),e=.58)
for s in [-1,1]:
    puff(leather,(s*.161,.507,1.013),(.033,.016,.099),e=.47,n=8,m=6)
    puff(cream,(s*.161,.525,.988),(.038,.011,.025),e=.44,n=8,m=4)
puff(trim,(0,.527,.856),(.061,.009,.061),.785,.51)
puff(cream,(0,.537,.856),(.027,.009,.027),.785,.46)
# Rolled sleeping mat with bands and a painted end.
puff('43a896',(0,.356,1.245),(.362,.103,.101),e=.52)
for s in [-1,1]:
    puff(leather,(s*.173,.356,1.245),(.029,.107,.105),e=.63)
    for j,c in enumerate([trim,'80d6ad',teal]):
        puff(c,(s*(.36+j*.005),.356,1.245),(.01,.081-.022*j,.081-.022*j))

bind='Head'
puff(hair,(0,.052,1.556),(.417,.367,.38),n=24,m=14)
puff(skin,(0,-.052,1.501),(.388,.348,.337),e=.88,n=32,m=20)
for s in [-1,1]:
    puff(skin,(s*.385,-.062,1.464),(.067,.069,.089))
    puff(hair,(s*.338,-.188,1.588),(.078,.104,.167),s*.25)
    puff(ink,(s*.149,-.385,1.491),(.044,.024,.069),n=16)
    puff('fff9dd',(s*.149-.012,-.407,1.514),(.014,.007,.016),n=8,m=5)
    puff('f57e62',(s*.222,-.348,1.413),(.057,.014,.026),n=12)
    cord(hair,[(s*.094,-.387,1.604),(s*.15,-.38,1.623),(s*.21,-.358,1.607)],.014)
puff('ff9966',(0,-.4,1.433),(.031,.024,.02))
cord('7a3533',[(x,-.378+abs(x)*.04,1.35+4*x*x) for x in [-.058,-.03,0,.03,.058]],.009)
for i in range(5):
    puff('542a30',(-.276+.13*i,-.273-.045*sin(i*.78),1.675+.01*i),(.069,.048,.101),.69)
# Ribbed cap, turned hem, enamel trail badge.
puff('ef8c14',(0,.015,1.842),(.444,.411,.27),e=.87,n=24,m=12)
puff(gold,(0,.008,1.764),(.465,.444,.109),e=.98,n=32)
for i in range(32):
    a=tau*i/32
    puff('ffca37',(.454*cos(a),.008+.434*sin(a),1.765),(.016,.016,.047),n=6,m=4)
puff('ee7317',(0,.012,2.117),(.103,.101,.084))
puff(trim,(.079,-.455,1.766),(.071,.018,.071),.785,.52)
puff(cream,(.079,-.475,1.766),(.031,.012,.031),.785,.48)

geo=bpy.data.meshes.new("Scout")
geo.from_pydata(verts,[],faces)
geo.update()
attr=geo.color_attributes.new(name="Palette",type='FLOAT_COLOR',domain='POINT')
attr.data.foreach_set("color",[x for c in shades for x in c])
obj=bpy.data.objects.new("Scout",geo)
sc.collection.objects.link(obj)
for poly in geo.polygons:
    poly.use_smooth=True
mat=bpy.data.materials.new("Trail palette")
mat.use_nodes=True
nodes=mat.node_tree.nodes
src=nodes.new("ShaderNodeVertexColor")
src.layer_name="Palette"
mat.node_tree.links.new(src.outputs[0],nodes.get("Principled BSDF").inputs["Base Color"])
geo.materials.append(mat)
data=bpy.data.armatures.new("Traveler")
rig=bpy.data.objects.new("Traveler",data)
sc.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
bpy.ops.object.mode_set(mode='EDIT')
for name,(a,b,parent) in bones.items():
    eb=data.edit_bones.new(name)
    eb.head,eb.tail=a,b
    if parent:
        eb.parent=data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for name,indices in weights.items():
    obj.vertex_groups.new(name=name).add(indices,1,'REPLACE')
obj.parent=rig
obj.modifiers.new('Skin','ARMATURE').object=rig
rig.animation_data_create()
def pose(name,angle=0,shift=(0,0,0),yaw=0,roll=0):
    pb=rig.pose.bones[name]
    basis=data.bones[name].matrix_local.to_3x3()
    pb.location=basis.inverted()@Vector(shift)
    pb.rotation_quaternion=(basis.inverted()@Matrix.Rotation(yaw,3,'Z')@Matrix.Rotation(roll,3,'Y')@Matrix.Rotation(angle,3,'X')@basis).to_quaternion()
    for path in ['location','rotation_quaternion']:
        pb.keyframe_insert(data_path=path,frame=f)
for name,length in [('Idle',60),('Walk',24)]:
    act=bpy.data.actions.new(name)
    act.use_fake_user=True
    rig.animation_data.action=act
    walk=name=='Walk'
    for f in range(1,length+2):
        t=(f-1)/length
        a=t*tau
        bob=-.054+.024*sin(a)**2 if walk else -.014+.006*sin(a)
        pose('Hips',shift=(0,0,bob))
        pose('Coat',.077 if walk else .015*sin(a),yaw=.106*cos(a) if walk else .04*sin(a))
        pose('Head',-.077+.032*sin(2*a) if walk else -.02*sin(a),yaw=-.08*cos(a) if walk else .125*sin(a),roll=.045*sin(a))
        pose('Pack',.037*sin(2*a) if walk else .01*cos(a))
        for s,k in [(-1,'R'),(1,'L')]:
            u=(t+(s<0)*.5)%1
            q=max(0,(u-.5)*2)
            # Contact phase: foot travels exactly .38 m backwards in .4 seconds.
            y=(.38*(2*u-.5) if u<=.5 else .19+.38*q-.76*q*q*(3-2*q)) if walk else 0
            lift=.138*sin(pi*q)**2 if walk else 0
            h=.54+bob-lift
            bend=acos(min(1,hypot(y,h)/.54))
            thigh=atan2(y,h)-bend
            pose('Thigh'+k,thigh)
            pose('Shin'+k,2*bend)
            pose('Boot'+k,-thigh-2*bend+.19*sin(pi*q)**2 if walk else -thigh-2*bend)
            pose('Arm'+k,.16+s*.46*cos(a) if walk else .04,roll=-s*.065)
            pose('Sleeve'+k,-.32+.105*s*cos(a) if walk else -.09)
    rig.animation_data.action=None
    track=rig.animation_data.nla_tracks.new()
    track.name=name
    track.strips.new(name,1,act)
    track.mute=name=='Walk'
sc.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Traveler.blend'),compress=True)
for tr in rig.animation_data.nla_tracks:
    tr.mute=False
bpy.ops.export_scene.gltf(filepath=str(out/'Traveler.glb'),export_animation_mode='NLA_TRACKS',export_anim_slide_to_zero=True,export_force_sampling=True,export_yup=True)
