"""Build the household from editable meshes. Run Blender in background, see prototypes/household."""
import json
import math
import os
import random
import sys
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector, Euler

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
mobile = 'mobile' in args
HEAD = json.loads(Path('constants/household-gaits.json').read_text())['head']
sitting = not mobile and 'standing' not in args
final = 'final' in args
out = Path('prototypes/household').resolve()
work = Path(os.environ.get('HOUSEHOLD_REVIEW', '/tmp/bp-house'))
work.mkdir(exist_ok=True, parents=True)
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.fps = 60
S.unit_settings.system = 'NONE'
rand = random.Random(86)
V = Vector
origin = V((0, 0, 0))
parent = None
joints = {}
col = S.collection
angular = 12 if mobile else 36


def linear(hexcode):
    return [((int(hexcode[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4)] + [1]


def mat(name, rgb, rough=.62, metal=0, cloth=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = linear(rgb)
    m.roughness, m.metallic = rough, metal
    if not mobile:
        node = m.node_tree.nodes.get('Principled BSDF')
        for k, value in [('Base Color', m.diffuse_color), ('Metallic', metal),
                         ('Roughness', rough), ('Sheen Weight', cloth)]:
            node.inputs[k].default_value = value
        if cloth:
            noise = m.node_tree.nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value = 120
            noise.inputs['Detail'].default_value = 2
            bump = m.node_tree.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value = .18
            bump.inputs['Distance'].default_value = .095
            m.node_tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
            m.node_tree.links.new(bump.outputs['Normal'], node.inputs['Normal'])
    return m


skin = mat('Peach', 'e7936b', .58)
skin2 = mat('Peach light', 'f7aa86')
wool = mat('Olive cable knit', '796444', .78, cloth=.12)
rib = mat('Rib knit', '69563a', .75, cloth=.12)
olive = mat('Moss wool', '676a42', .82, cloth=.1)
ochre = mat('Ochre lapels', 'de8f32', .78, cloth=.1)
caramel = mat('Caramel', 'b66625', .8, cloth=.11)
chocolate = mat('Chocolate twill', '58372b', .72, cloth=.09)
espresso = mat('Espresso', '422d23', .72, cloth=.09)
seam_brown = mat('Chestnut leather', '382117', .48)
nickel = mat('Warm nickel', 'bfb8a9', .34, .77)
cotton = mat('Almond cotton', 'fff2dc', .76, cloth=.105)
turnup = mat('Chocolate cuff', '492c20', .76, cloth=.105)
saffron = mat('Saffron thread', 'ecc586')
sage = mat('Olive facing', '50524a', .72, cloth=.11)
cap = mat('Peak', '14151a', .44)
oat = mat('Almond knit', 'cdbba6', .78, cloth=.16)
cream = mat('Salt knit', 'f4e3cc', .80, cloth=.16)
rust = mat('Cinnamon wool', 'c07956', .73, cloth=.12)
porcelain = mat('Milk', 'fff3dc', .45)
leather = mat('Vanilla leather', 'f6ead7', .48)
stitch = mat('Heel tab', 'e2d3bb')
gold = mat('Brushed gold', 'edb463', .28, .74)
jet = mat('Pet eyes', '160f11', .22)
nose = mat('Soft black', '221c1d', .38)
coffee = mat('Coffee', '563729')
fur = mat('Apricot fleece', 'bd7954', .86, cloth=.22)
curls = mat('Toffee', 'a76443', .85, cloth=.21)
biscuit = mat('Biscuit', 'df9965', .8, cloth=.23)
collar = mat('Cocoa collar', '362620')
backdrop = mat('Biscuit paper', 'ead3b9', .95)
stone = mat('Limestone', 'cbb29d', .88)


def place(name, data=None, p=(0,0,0), rot=(0,0,0), under=None):
    ob = bpy.data.objects.new(name, data)
    col.objects.link(ob)
    ob.parent = under if under is not None else parent
    ob.location = V(p) - (V(ob.parent['pivot']) if ob.parent else origin)
    ob.rotation_euler = rot
    return ob


def pivot(name, p, link=None):
    global parent
    parent = None
    ob = place(name, p=p, under=link)
    ob['pivot'] = list(p)
    ob.empty_display_size = 3
    joints[name] = ob
    parent = ob
    return ob


def mesh(name, ma, verts, faces, p=(0,0,0), rot=(0,0,0), smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(ma)
    if smooth:
        data.polygons.foreach_set('use_smooth', [True]*len(faces))
    return place(name, data, p, rot)


def rings(name, ma, rows, p=(0,0,0), rot=(0,0,0)):
    n = len(rows[0])
    faces = [(j+i, j+(i+1)%n, j+n+(i+1)%n, j+n+i) for j in range(0,(len(rows)-1)*n,n)
             for i in range(n)]
    faces.extend([tuple(reversed(range(n))), tuple(range((len(rows)-1)*n,len(rows)*n))])
    return mesh(name, ma, [pt for row in rows for pt in row], faces,p,rot)


def oval(name, ma, p, r, rot=(0,0,0), n=0):
    n = n or angular
    k = max(4, n//2)
    a,b,c = r
    rows = []
    for j in range(k+1):
        lat = (j/k - .5)*(pi-.002)
        rows.append([(a*cos(t*tau/n)*cos(lat),b*sin(t*tau/n)*cos(lat),c*sin(lat)) for t in range(n)])
    return rings(name,ma,rows,p,rot)


def sample(rows, count):
    if count <= 1:
        return rows
    out = []
    for i in range(len(rows)-1):
        prev,a,b,nxt = rows[max(0,i-1)],rows[i],rows[i+1],rows[min(i+2,len(rows)-1)]
        for step in range(count):
            t = step/count
            out.append(tuple(x+(y-u)*t*.5+(2*u-5*x+4*y-v)*t*t*.5+
                             (3*(x-y)-u+v)*t*t*t*.5 for u,x,y,v in zip(prev,a,b,nxt)))
    return out+[rows[-1]]


def signpow(x, power):
    return math.copysign(abs(x)**power, x)


# Each section controls height, width, depth, then offset. Soft rectangular
# sections form the faces, tailored clothing, turned cuffs and sneakers.
def loft(name, ma, p, sections, power=1, rot=(0,0,0), detail=3, n=0):
    profiles = [(*s, *([0]*(5-len(s)))) for s in sections]
    n = n or angular
    rows = []
    for z,a,b,x,y in sample(profiles,1 if mobile else detail):
        rows.append([(x+a*signpow(cos(t*tau/n),power),y+b*signpow(sin(t*tau/n),power),z) for t in range(n)])
    return rings(name,ma,rows,p,rot)


def pipe(name, ma, points, r, refine=3, n=0):
    n = n or (6 if mobile else 12)
    line = sample([(*p, r if isinstance(r,(int,float)) else r[i]) for i,p in enumerate(points)], 1 if mobile else refine)
    rows = []
    axis = None
    for i,pt in enumerate(line):
        tangent = (V(line[min(len(line)-1,i+1)][:3])-V(line[max(0,i-1)][:3])).normalized()
        if axis is None:
            axis = V((0,1,0)) if abs(tangent.y) < .91 else V((0,0,1))
        side = tangent.cross(axis).normalized()
        axis = side.cross(tangent).normalized()
        rows.append([V(pt[:3])+pt[3]*(axis*cos(j*tau/n)+side*sin(j*tau/n)) for j in range(n)])
    return rings(name,ma,rows)


def hoop(name, ma, p, radius, gauge, rot=(0,0,0)):
    n = 18 if mobile else 56
    pts = [V(p)+Euler(rot).to_matrix()@V((radius*cos(j*tau/n),0,radius*sin(j*tau/n))) for j in range(n+1)]
    return pipe(name,ma,pts,gauge,1)


def box(name, ma, p, size, bevel=1, rot=(0,0,0)):
    a,b,c = [d*.5 for d in size]
    ob = rings(name,ma,[[(-a,-b,z),(a,-b,z),(a,b,z),(-a,b,z)] for z in (-c,c)],p,rot)
    if not mobile and bevel:
        m = ob.modifiers.new('Soft edge','BEVEL')
        m.width, m.segments, m.harden_normals = bevel,4,True
        ob.modifiers.new('Flat faces','WEIGHTED_NORMAL')
    return ob


def taper(distance, span):
    return math.exp(-(distance/span)**2)


def vertex_tint(ob, colors):
    # Preserve the same subtle variation in the studio and mobile palettes.
    attr = ob.data.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
    attr.data.foreach_set('color', [v for color in colors for v in color])
    ob.data.color_attributes.active_color = attr
    if not mobile:
        mat = ob.data.materials[0].copy()
        mat.name = ob.name+' tones'
        ob.data.materials[0] = mat
        paint = mat.node_tree.nodes.new('ShaderNodeVertexColor')
        paint.layer_name = 'Tint'
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        mat.node_tree.links.new(paint.outputs['Color'], bsdf.inputs['Base Color'])


def face(f, z, night=False):
    """Attach the editable portrait to the skull, with one shared pair of eyes."""
    global parent
    head = parent
    if night:
        eyes = pivot('Night Eyes',joints['Head']['pivot'],joints['Head'])
        parent = head
    label = 'Mia' if f else 'Alex'
    with bpy.data.libraries.load(str(out/'faces.blend'), link=False) as (_, library):
        library.collections = [label]
    source = library.collections[0]
    for part in source.all_objects:
        if part.type != 'MESH':
            continue
        surface = part['surface']
        if surface == 'sample' or (mobile and surface == 'lens') or (night and surface in ('glasses','earring')):
            continue
        # The eyelids and eyes remain visible through outfit changes.
        # Only one copy of their Blink shape is exported.
        if surface == 'eyes' and mobile and not night:
            continue
        joint = eyes if mobile and surface == 'eyes' else head
        ob = part.copy()
        col.objects.link(ob)
        ob.parent = joint
        ob.location += V((0,0,z)) - V(joint['pivot'])
    # Copies keep their source meshes and shape keys.
    for part in list(source.all_objects):
        bpy.data.objects.remove(part,do_unlink=True)
    bpy.data.collections.remove(source)


def coffee_cup(p):
    x,y,z = p
    loft('Paper cup',porcelain,p,[(0,12,12),(1,12.5,12.5),(42,16.3,16.3),(43,16.3,16.3)])
    loft('Kraft band',oat,p,[(9,13.7,13.7),(27,15.4,15.4)],detail=1)
    loft('Sip lid',leather,p,[(41,17,17),(43,17.4,17.4),(44,16,16),(46,15,15),(47,14,14)])
    oval('Sip',coffee,(x,y+(-11 if sitting else 13),z+47),(3,1,.25))


def hands(s,f,x,y,z):
    tone=skin2 if f else skin
    oval('Palm',tone,(x+s*18,y,z+18),(8.2,9,11))
    pipe('Thumb',tone,[(x+s*21,y+3,z+22),(x+s*17,y+5,z+29),(x+s*14,y+4,z+31)],[3.6,3,2.1])
    for j in range(4):
        h=z+11+4.4*j
        tip=x+s*(7+abs(j-2)*1.3)
        pipe('Finger',tone,[(x+s*21,y-2,h),(x+s*19,y-10,h+1),(x+s*14,y-14,h+1),
             (tip,y-15,h)],[2.65,2.45,2.25,2])
        oval('Fingertip',tone,(tip,y-15,h),(2,2,2),n=8 if mobile else 14)


def neck(f, h):
    # Define throat and nape independently. Turn the throat under the jaw,
    # narrow the nape below the skull, then fan out toward the shoulders.
    # The upper rings are buried in the moving head even in a downward nod.
    # Upper throat in head coordinates. The short rings soften the turn
    # beneath the chin without shrinking the neck at the collar.
    throat = [
        (-85,18,17.4,18.3),(-72,17.4,16.9,18.3),(-65,16.1,16.5,17.5),
        (-59,14.4,15.4,16.1),(-54,12.9,13.7,14.6),(-50,11.8,12.3,13.3),
        (-47,11.25,11.35,12.9),(-44,11.05,11,12.6),(-41,10.95,11.06,12.5),
        (-39,10.9,11.38,12.6),(-37.4,10.85,11.94,12.8),(-36.4,10.8,12.54,13),
        (-35.8,10.8,13.06,13.25),(-35.25,10.8,13.91,13.45),(-34.9,10.85,14.66,13.65),
        (-34.7,10.9,15.25,13.8),(-34.55,11,16.6,13.96),(-34.1,11.2,17,14.08),
        (-31,11.55,16.87,14.36),(-27,12,16.5,15),(-23,12.4,16.2,16.5),
        (-21.5,12.8,16.1,17.1),(-20,13,16,17.5),(-18,13,15.5,17.9),(-16,13,15,18.1),(-12,11,13,17.4)
    ]
    rows = []
    n = 40 if mobile else 52
    for z, width, front, back in throat:
        z -= (.58 if f else .95)*taper(z+35,7)
        if f:
            width *= .855
        else:
            # The broader male mandible descends further below the mouth.
            z -= 3.52*taper(z+35,11)
            front += 1.67
        # The short turn beneath the chin is local to the throat. Keep the
        # sternomastoid and the back of the neck smooth across those rings.
        # Gradually gather the front from chin to larynx.
        front += .93*taper(z+(37.6 if f else 41.3),3.7)
        v = z if f else z + 3.52
        t = min(1,max(0,(v+48)/10))
        t = t*t*(3-2*t)
        width = width*(1-t) + t*(.855 if f else 1)*(10.82+.0044*(v+38)**2)
        back = back*(1-t) + t*(12.67+.0095*(v+41)**2)
        if not f:
            back += 1.09
        # Round the insertion under the occiput. A broad upper nape blends
        # into the skull behind the ears, then narrows below the hairline.
        back += (2.95 if f else 2.22)*taper(z+17.3,9.63)
        width += (2.94 if f else 2.68)*taper(z+20.4,8.82)
        plane = front*(1-t) + t*(10.98+.008*(v+40)**2+(0 if f else 1.67))
        row = []
        for j in range(n):
            angle = tau*j/n
            a = sin(angle)
            y = .5*(back-plane+(plane+back)*a)
            y -= (front-plane)*max(0,-a)**11
            # Bring the base of the neck out towards the clavicles.
            base_width = (1.3 if f else 1.15)*taper(z+57,10.8)
            # Let the upper sternomastoid run under the ear. Offset laterally
            # while retaining the front of the throat and the nape contour.
            upper = (3.3 if f else 4.35)*taper(z+17,10.2)*taper(y-4.8,8.7)
            row.append(((width*1.065+base_width+upper)*cos(angle),y,z))
        rows.append(row)
    ob = rings('Neck',skin2 if f else skin,rows,(0,0,h),(0,0,0))
    # Subtle paired ridges descending from behind the ears to the clavicles.
    base = tuple(ob.data.materials[0].diffuse_color)
    colors = []
    for vertex in ob.data.vertices:
        p = vertex.co
        a = math.atan2(abs(p.x),-p.y)
        crest = 1.27+(p.z+36)*.034
        relief = .95*taper(a-crest,.31)*taper(p.z+43,17)
        p.xy *= 1+relief/16
        if not f:
            p.x *= 1-.17*taper(p.z+50,21)
        shade = 1-.41*taper(p.z+32,15.2)*(.89+.11*cos(a))+(.082 if f else .116)*taper(p.z+21.4,6.6)*taper(a-1.89,.84)
        colors.append(tuple(v*shade for v in base[:3])+(1,))
    vertex_tint(ob,colors)
    return ob


def collar_slope(ob):
    # The collar sits higher at the nape, lower at the hollow of the throat.
    for vertex in ob.data.vertices:
        p = vertex.co
        p.z += .025*p.y


def shape_yoke(f, h, night=False):
    # Raise the neckline and inner shoulder together. Keep the armholes
    # and the skull pivot fixed so hand, cup and pillow contacts stay put.
    joint = ('Night ' if night else '') + ('Pullover' if f else 'Blazer')
    anchor = joints[joint]
    rise = (11.9 if f else 7.6) if night else (5.9 if f else 5.85)
    # Roll the front of the collar in towards the throat. The head tips
    # down independently of the chest when reading or reaching for the floor.
    base = V(anchor['pivot'])
    depth = 5.48 if f else 5.22
    drop = (2.78 if night else 2.04) if f else 1.67
    for part in anchor.children:
        if part.type != 'MESH':
            continue
        origin = base + part.location
        rotation = part.rotation_euler.to_matrix()
        local = rotation.transposed()
        for vertex in part.data.vertices:
            p = origin + rotation @ vertex.co
            height = min(1,max(0,(p.z-h+104)/41))
            inset = min(1,max(0,(62-abs(p.x))/40))
            yoke = rise*height**2*(3-2*height)*inset**2*(3-2*inset)
            span = 35 if f else 42
            slope = (1.7 if f else 2.6) if night else (4.4 if f else 6.7)
            yoke += slope*taper(abs(p.x)-span,14)*height
            rim = min(1,max(0,(p.z+yoke-base.z-(20 if f else 56))/8))
            front = min(1,max(0,(2-p.y)/16)) * rim
            vertex.co += local @ V((0,depth*front,yoke-drop*front))
        part.data.update()


def tailor(b,sections,power):
    """Fit the inset and both facings to the same horizontal cuts as the outer shell."""
    def front(x,z,extra=0):
        for (lo,w,d),(hi,W,H) in zip(sections,sections[1:]):
            if z<=hi:
                u=max(0,(z-lo)/(hi-lo))
                w,d=w+(W-w)*u,d+(H-d)*u
                break
        else:
            _,w,d=sections[-1]
        return (x,-extra-d*max(.001,1-abs(x/w)**(2/power))**(power/2),b+z)

    def panel(label,ma,pattern,side=1,lift=1.6):
        rows=[]
        for z,start,end in pattern:
            line=[side*(start+(end-start)*i/8) for i in range(9)]
            outside=[front(x,z,lift+.94*sin(i*pi/8)) for i,x in enumerate(line)]
            inside=[front(x,z,-1.55) for x in reversed(line)]
            rows.append((outside+inside)[::side])
        return rings(label,ma,rows)
    return front,panel


def fluting(ob,count,depth):
    # Sculpt the ribbed bands into the surface, including the back and cuffs.
    for v in ob.data.vertices:
        a=math.atan2(v.co.y,v.co.x)
        v.co.xy*=1+depth*math.cos(count*a)
    ob.data.update()
    return ob


def quarter_zip(b):
    h=HEAD['alex']['eyes'] if mobile else b+288
    neck(False,h)
    if mobile:
        # Keep the exported slot and its 16 folds for both clothing layers.
        pivot('Blazer',(0,0,b+167),parent)
    chest=[(11,53,36),(17,56,39),(23,59,40),(29,58,39),(39,55,37),(62,53,36),
           (89,51,35),(118,51,35),(148,53,36),(173,55,35),(189,54,32),
           (197,47,29),(203,36,25),(207,26,21),(210,18,17)]
    p=(0,0,b)
    # A bias in the rib direction makes alternating cable columns. Bake both
    # height and shade into the mobile garment so the folds also move the knit.
    rows=sample(chest,3 if mobile else 9)
    n=96 if mobile else 240
    coat=loft('Cable knit',wool,p,rows,.88,detail=1,n=n)
    colors=[]
    base=wool.diffuse_color
    for v in coat.data.vertices:
        x,y,z=v.co
        a=math.atan2(x,-y)
        braid=math.cos(24*a+1.25*math.sin(z*.39)*math.sin(12*a))
        seam=math.cos(12*a)
        height=.52*braid-.37*seam
        v.co.xy*=1+height*.015
        light=.97+.073*braid-.043*seam
        colors.append((*[k*light for k in base[:3]],1))
    coat.data.update()
    vertex_tint(coat,colors)
    fluting(loft('Elastic waist',rib,p,[(0,51,36),(3,54,37),(17,55,38),(20,54,37)],
                 .91,n=132),44,.013)
    front,panel=tailor(b,chest,.88)
    # Lower the front under the jaw and roll the ribbing up around the nape.
    band=fluting(loft('Funnel collar',rib,p,[(198,32,28),(205,29,25),(215,24,22),
                       (219,23,21),(221,21,19)],n=96),32,.024)
    for vertex in band.data.vertices:
        q=vertex.co
        q.z-=max(0,(q.z-198)/23)*max(0,-q.y/20)*(7+11*taper(q.x,13))
    band.data.update()
    collar_slope(loft('Cotton collar',cotton,p,[(202,20,19),(208,20,19),
                                               (215,17.4,17.6),(217,16.3,17)],n=32))
    panel('Shirt placket',cotton,[(176,-1,1),(190,-8,8),(198,-15,15),
                                  (204,-18,18),(210,-14,14)],lift=2.8)
    for side in (-1,1):
        panel('Collar point',porcelain,[(189,9,10),(201,3,18),(209,5,16),(215,10,14)],side,4.3)
        panel('Turned ribbing',rib,[(176,.2,2),(189,5,15),(199,11,26),(205,14,30),
                                    (209,15,25),(215,14,21),(219,16,19)],side,4.5)
        pipe('Zip tape',seam_brown,[front(side*x,z,5) for x,z in
             [(1.2,156),(1.2,176),(6,190),(11,199),(14,205),(15,210),(15,215)]],1.28)
        pipe('Nickel track',nickel,[front(side*x,z,6) for x,z in
             [(.78,156),(.78,176),(5.5,190),(10.5,199),(13.5,205),(14.6,210),(14.6,215)]],.59)
    for i in range(11):
        z=157+i*1.86
        pipe('Zip tooth',nickel,[front(x,z,6.1) for x in (-1.36,1.36)],.46,n=5)
    box('Slider',nickel,front(0,177,6.2),(4.5,2.1,5),.66)
    pipe('Zip pull',nickel,[front(x,z,8) for x,z in
         [(-1,177),(-1.3,170),(1.3,170),(1,177)]],.76)
    oval('Pearl button',porcelain,front(0,191,4),(1.6,.7,1.6))


def autumn_jacket(b):
    neck(True,HEAD['mia']['eyes'] if mobile else b+247)
    if mobile:
        pivot('Pullover',(0,0,b+167),parent)
    hem=34 if sitting else -3
    p=(0,0,b)
    chest=[(hem,51,37),(hem+4,53,38.5),(46,51.5,38),(62,48,36),(72,46,34),
           (84,45,33),(96,46,35),(112,49,39),(126,51,40.5),(140,51,38.5),
           (153,51,34),(165,49,30),(174,42,26),(180,28,21),(183,14,14)]
    # Keep a continuous lining under the open front. The band and both
    # lapels follow the same garment folds through a sit or a long reach.
    loft('Lower jacket',caramel,p,chest[:4],.9,n=32)
    loft('Olive jacket',olive,p,sample(chest[3:],2),.9,n=32)
    front,panel=tailor(b,chest,.9)
    panel('High waist',chocolate,[(z,-w,w) for z,w in
          [(hem,26),(46,22),(62,20),(72,20),(78,19)]])
    panel('Fine merino',cream,[(z,-w,w) for z,w in
          [(75,21),(84,22),(96,21),(112,20),(126,20),(140,20),
           (153,19),(165,18),(174,17),(180,16),(183,13)]])
    fluting(loft('Roll neck',cream,p,[(172,22,22),(179,20,20),(183,19.5,19),
                   (188,19,18.9),(191,18,18)],.96,n=96),32,.015)
    panel('Belt',seam_brown,[(68,-22,22),(70,-22,22),(78,-22,22),(80,-22,22)],lift=3.1)
    hoop('Buckle',gold,front(0,74,5.1),6.5,.9)
    pipe('Buckle pin',gold,[front(x,74,5.5) for x in (-7,-2)],.68)
    for side in (-1,1):
        panel('Belt keeper',chocolate,[(67,13,16),(81,13,16)],side,5)
        panel('Facing',ochre,[(hem,24,30),(46,20,26),(62,18,25),(79,17,26),
                              (95,17,27),(110,18,29)],side,3.8)
        panel('Notched lapel',ochre,[(80,17,22),(96,17,27),(112,17,31),(126,17,35),
              (140,17,38),(145,16,38),(153,15,26),(155,15,33),
              (165,15,32),(174,13,26),(180,12,22),(185,11,14)],side,4.2)
        seam=[(26,96),(30,112),(34,126),(37,140),(37,144),(26,151)]
        pipe('Lapel topstitch',caramel,[front(side*x,z,4.67) for x,z in seam],.36)
        if not sitting:
            panel('Patch pocket',ochre,[(19,30,46),(22,28,48),(36,28,48),(39,30,46)],side,2.4)
            pipe('Pocket welt',caramel,[front(side*x,37,3.9) for x in (29,35,41,46)],.45)
        for z in (51,84):
            oval('Horn button',caramel,front(side*22,z,5.9),(3.1,1.4,3.1))
            oval('Inset',ochre,front(side*22,z,6.96),(1.7,.45,1.7),n=8)
        chain=[(0,154),(8,157),(14,162),(17,168),(18,174),(17,178),(15,182)]
        pipe('Gold chain',gold,[front(side*x,z,3.5) for x,z in chain],.46)
    oval('Pendant',gold,front(0,153,3.9),(1.72,1.12,2.45))


def ribbing(ma, centre, width, depth, height, count):
    if mobile:
        return
    x,y,z = centre
    for i in range(count):
        a = i*tau/count
        pipe('Knit rib',ma,[(x+width*cos(a),y+depth*sin(a),h) for h in (z,z+height)],.52,1,6)


# Raise the shoulder inside the deltoid. Split the extra length between
# humerus and forearm. Cup/Palm-1 sit in the palm, about 15 / 13.2 units
# below the wrist, so leave a little more length above the elbow.
SHOULDER_RISE = 20


def elbow_rise(scale):
    return SHOULDER_RISE * scale / 2 - 4


def mobile_hand(side,x,y,z,f):
    # Match the two hands. The narrow wrist stays tucked into the cuff,
    # while the thumb and palm can turn together independently of the sleeve.
    tone=skin2 if f else skin
    pipe('Wrist',tone,[(x,y+2,z+20),(x,y,z+3)],7.5 if f else 8.5)
    pivot('Cup' if side==1 else 'Palm-1',(x,y,z),parent)
    r=.88 if f else 1
    loft('Palm',tone,(x,y,z),[(-7*r,4*r,8*r),(-4*r,6.6*r,11.3*r),
         (3*r,7.8*r,11.6*r),(10*r,7*r,9.5*r),(15*r,6.4*r,7*r)],.84)
    oval('Thumb',tone,(x-side*5*r,y-9.5*r,z+2*r),(4.1*r,4.6*r,9.3*r),(-.32,.19*side,0))
    for i,length in enumerate((13,15,14,11)):
        base=V((x,y,z))+r*V((0,(i-1.5)*5.2,-2))
        end=base+r*V((-side*(2.5+.55*i),(i-1.5)*.8,-length))
        finger=pipe('Finger',tone,[base,base.lerp(end,.33)+V((1.3*side,0,0)),
             base.lerp(end,.65)+V((1.2*side,0,0)),end],[3.3*r,3.15*r,2.85*r,2.45*r],n=8)
        tip=oval('Fingertip',tone,end,(2.45*r,)*3,n=8)
        finger['digit']=tip['digit']=i


def sleeve(s,f,elbow,fabric,night=False):
    """Continuous mobile sleeve. The centre ring is on the elbow pivot."""
    r=.84 if f else 1
    # The loose knit gathers above the band. The cotton and jacket taper.
    if night:
        lower=[(-81,12,12,0,-14),(-73,15,15,0,-13),(-55,18,18,0,-10)]
        if f:
            lower=[(-85,12,12,6,-14),(-75,15,15,6,-13),(-55,18,18,5,-10)]
        lower=[(z*r,a*r,b*r,s*x,y) for z,a,b,x,y in lower]
        width=17.5*r
    elif f:
        lower=[(-51,13,14,6*s,-12),(-46,18,19,7*s,-12),(-41,20,21,7*s,-12),(-38,18,19,7*s,-10)]
        width=18.5
    else:
        lower=[(-62,12,13,0,-13),(-55,18,19,s,-12),(-48,19,20,s,-12),(-44,16,17,s,-11),(-41,18,19,s,-10)]
        width=17.5
    # Keep the cuff anchored above the hand when relocating the hinge.
    lower=[(z-elbow_rise(r),a,b,x,y) for z,a,b,x,y in lower]
    # The upper arm rounds over the biceps and triceps. The forearm
    # thickens just below the joint, then tapers towards the wrist.
    elbow_rows=[]
    for z in (-36,-29,-22,-15,-9,-4,0,4,9,15,22,29,36):
        offset=s*(max(-z,0)*(.18 if f else .045)-max(z-8,0)*.087)
        w=width+(.7 if z<0 and f else 0)+max(z,0)*.042
        belly=max(0,1-((z-34)/31)**2) if z>0 else max(0,1-((z+23)/22)**2)
        if not night and z<0:
            w+=1.38*math.sin(z*.42+.3*s)
        depth=w+.65+1.25*belly*r
        elbow_rows.append((z*r,w+.55*belly*r,depth,offset,-abs(z)*(.215 if z<0 else .022)))
    if f and not night:
        cap=[(46,20,21,2*s,0),(59,19,20,-3*s,-1),(70,17,18,-7*s,-2),
             (78,12,14,-11*s,-3),(82,5,6,-14*s,-3)]
    else:
        cap=[(z*r,x*r,y*r,-s*k*r,d) for z,x,y,k,d in [
            (48,20,22,6,-2),(64,21,23,10,-3),(78,20,21,13,-4),
            (88,16,17,15,-4),(94,10,10,17,-4),(97,4,4,19,-4)]]
    # Blend back into the deltoid at the original armhole.
    cap=[(z+min(1,(z/r-36)/34)*((SHOULDER_RISE-5)*r-elbow_rise(r)),a,b,x,y) for z,a,b,x,y in cap]
    loft('Sleeve',fabric,elbow,lower+elbow_rows+cap,.95,n=16)


def trousers(s,f,x,b,fabric,night=False):
    knee=b*.58
    if night:
        hem=[(41,21,20),(55,23,22)]
        hip=[(b-24,25,27),(b+12,24,26,-s*3),(b+27,23,24,-s*5),(b+40,19,20,-s*6)]
    elif f:
        hem=[(49,20,20),(76,22,22)]
        hip=[(180,26,28,-s),(203,25,27,-2*s),(221,24,26,-4*s),(241,23,26,-5*s),(258,21,24,-6*s)]
    else:
        hem=[(57,27,24),(64,27,24)]
        hip=[(b-54,26,27),(b-25,27,29),(b-6,26,28,-s*4),(b+8,24,27,-s*6),(b+42,22,25,-s*7)]
    rows=[(knee+z,24+max(0,-z-14)*(-.04 if f or night else .035),24+max(0,z)*.05)
          for z in (-42,-32,-24,-17,-11,-5,0,5,11,17,24,32)]
    loft('Trouser leg',fabric,(x,0,0),hem+rows+hip,.9,n=16)


def jacket_sleeve(side,arm,b,elbow):
    x=elbow[0]
    if mobile:
        sleeve(side,True,elbow,olive)
    else:
        loft('Raglan shoulder',olive,(x,0,b),[(68,5,6,0,-1),(73,13,14,side,-1),(78,16,17,side*2,-1),
            (86,18,19,side*3,-1),(119,19,20,side*6,0),(139,20,21,side*2,0),
            (152,19,20,-side*3,-1),(161,16,17,-side*7,-2),
            (166,11,13,-side*10,-3),(169,5,6,-side*13,-3)],.93,n=16 if mobile else 36)
    pivot('Forearm'+str(side),elbow,arm)
    wrist=x+side*6
    if not mobile:
        loft('Balloon sleeve',olive,(x,0,b),[(23,10,11,side*6,-12),(32,13,14,side*6,-12),
            (39,18,19,side*7,-12),(51,19,20,side*8,-10),(59,19,20,side*8,-9),
            (68,19,20,side*7,-7),(76,19,20,side*5,-4),(85,18,19,side*3,-1),
            (94,15,16,side*2,0),(100,9,10,side,0),(103,4,5,0,0)],.93,n=16 if mobile else 36)
    roll=32 if mobile else 21
    loft('Turned cuff',ochre,(wrist,-12,b+roll),[(-2,14,14),(0,16,16),(16,18,18),(18,17,17)],.9,n=24)
    if mobile:
        pipe('Forearm',skin2,[(wrist,-14,b+15),(wrist,-12,b+36)],[7.5,10],n=14)
        if side==1:
            loft('Watch strap',seam_brown,(wrist,-13,b),[(18,9,10),(24,9.5,10.5)],n=16)
            oval('Watch bezel',gold,(wrist,-23,b+21),(5.8,2,5.8),n=18)
            oval('Dial',cream,(wrist,-24.4,b+21),(4.5,.96,4.5),n=18)
            pipe('Hands',seam_brown,[(wrist-2,-25.5,b+23),(wrist,-25.5,b+21),(wrist+3,-25.5,b+22)],.46)
    else:
        ribbing(ochre,(wrist,-12,b+21),16,16,16,22)
    if side==1 and not mobile:
        # Keep the mug and its original wrist pivot for the studio sip loop.
        cp=(x,-48,b+3.36)
        pipe('Wrist',skin2,[(wrist,-13,b+22),(x+16,-36,b+22)],9)
        pivot('Cup',(x+16,-36,b+22.36),parent)
        hands(side,True,*cp)
        coffee_cup(cp)
    elif mobile:
        mobile_hand(side,wrist,-14,b+5,True)
    else:
        oval('Palm',skin2,(wrist,-14,b+5),(8.2,10.4,15))
        oval('Thumb',skin2,(wrist-side*6,-21,b+7),(4,5,8))


def pleated_trousers(side,x,b,root):
    thigh=pivot('Thigh'+str(side),(x,0,b+32),root)
    knee=b*.58
    if mobile:
        trousers(side,True,x,b,chocolate)
    else:
        loft('Pleated trouser',chocolate,(x,0,0),[(knee-23,6,6),(knee-16,18,18),(knee,24,24),
             (180,26,28,-side),(203,25,27,-2*side),(221,24,26,-4*side),
             (241,23,26,-5*side),(258,21,24,-6*side)],.9)
    pivot('Shin'+str(side),(x,0,knee),thigh)
    if not mobile:
        loft('Creased leg',chocolate,(x,0,0),[(49,20,20),(76,22,22),(knee-42,23,23),
             (knee-30,23.5,23.5),(knee-19,24,24),(knee-10,24,24),(knee,24,24),
             (knee+16,18,18),(knee+23,6,6)],.9)
    loft('Folded turnup',turnup,(x,0,0),[(49,22,23),(50,23,24),(66,23,24),(67,22,23)],.9)
    pipe('Topstitch',saffron,[(x+23*signpow(cos(a*.1),.9),24.35*signpow(sin(a*.1),.9),53)
                             for a in range(31,64,4 if mobile else 1)],.5,1)
    pipe('Ankle',skin2,[(x,0,22),(x,0,63)],8.7)
    pivot('Foot'+str(side),(x,0,18),parent)
    shoe(x,0,side*.14,True)


def shoe(x,y,yaw, f):
    # Keep the original sole and toe contact patch for the walk solver.
    p=(x,y,0)
    def local(px,py,pz):
        return V(p)+Euler((0,0,yaw)).to_matrix()@V((px,py,pz))
    rot=(0,0,yaw)
    loft('Boot shaft',seam_brown,p,[(11,9,10),(25,9,10),(31,10,10),(36,9.5,10),(48,10,10),(49,10,10)],rot=rot)
    for j in range(2):
        hoop('Ribbing',espresso,local(0,0,42+4*j),9.9,.8,(pi/2,0,0))
    loft('Outsole',seam_brown,p,[(0,13,31,0,-17),(1,15,33,0,-17),(5,15,34,0,-17),(6,14,33,0,-17)],.71,rot)
    loft('Laced derby',chocolate,p,[(5,14.7,33,0,-17),(11,14.9,32,0,-16),(16,14,29,0,-14),
        (20,13,21,0,-6),(25,12.5,16,0,-2),(28,11,13,0,-1)],.77,rot)
    for i in range(4):
        pipe('Lace',seam_brown,[local(u,-33+4*i,19.15+1.91*i-(u/9)**2*1.6) for u in (-9,0,9)],1.19)
    if not mobile:
        for s in (-1,1):
            pipe('Quarter seam',espresso,[local(s*14,-22,13),local(s*14,-14,9),local(s*14,-5,13),local(s*12,6,25)],.58)
    box('Heel loop',espresso,local(0,13,24),(5,4,13),1.2,rot)


pine = mat('Juniper poplin', '236568', .76, cloth=.12)
rose = mat('Rose poplin', 'cf6b76', .76, cloth=.12)
quilt = mat('Cloud quilt', '99bcbc', .8, cloth=.12)


def waistband(f,fabric,b):
    # Bridge the two separately rotating trouser legs under the top.
    # Keep a rounded seat even when a knee is lifted onto the bed.
    w=41 if f else 47
    loft('Trouser seat',fabric,(0,0,b+32),[(-24,w*.62,14),(-19,w*.86,20),
         (-11,w,24),(0,w,25),(12,w-3,24),(21,w-6,21)],.84,n=20)


def nightwear(f,b,h):
    # Alternative surfaces follow the very same joint transforms and IK.
    fabric=rose if f else pine
    r=.84 if f else 1
    def layer(key):
        link=joints[key]
        return pivot('Night '+key,link['pivot'],link)
    layer('Head')
    face(f,h,True)
    layer('Chest')
    top=b+(180+SHOULDER_RISE)*r
    collar=h-64
    neck(f,h)
    layer('Pullover' if f else 'Blazer')
    for s in (-1,1):
        oval('Inset shoulder',fabric,(s*40*r,0,top-5*r),(19*r,14*r,16*r))
    waist=b+6
    shirt=[(waist,60*r,38),(waist+6,61*r,39),
         (b+18,60*r,38.5),(b+32,59*r,38),(b+46,57*r,37),(b+59,55*r,36),(b+78,50*r,34),
         (b+98,50*r,35),(top-32,51*r,36),(top-7,56*r,32),
         (top+4,55*r,30),(min(top+10,collar-3),45*r,27),(collar,24,23,0,-1)]
    loft('Sleep shirt',fabric,(0,0,0),sample(shirt,2),.8,n=20)
    collar_slope(loft('Collar stand',fabric,(0,-1,collar),[(-7,27,25),(3,24,23),(7,21.4,21.5)],n=20))
    collar_slope(loft('Collar piping',cream,(0,-1,collar),[(3,24.4,23.4),(6,22.6,22.5)],n=20))
    loft('Piped hem',cream,(0,0,0),[(waist+4,61*r,39.6),(waist+7,61.4*r,39.6)],.8,n=20)
    for s in (-1,1):
        pipe('Revere',cream,[(s*17,-15,collar+2),(s*24,-24,collar-12),(s*17,-31,top-4),
              (0,-37,top-39)], [4,6,5,1.3])
    pipe('Placket',cream,[(0,-36,top-37),(0,-34,b+70),(0,-39.5,waist+6)],1.2)
    for i in range(4):
        oval('Pearl',porcelain,(4,-39+3*sin(i*pi/3),waist+18+i*(top-waist-64)/3),(2.8,2,2.8))
    # Appliqués sit on the curved front, including the narrower sizes.
    for x,z in [(-26,38),(25,57),(-20,83),(26,107),(-29,121)]:
        def print_point(dx,dz):
            h=z*r+dz
            w,d=(59-(h-32)*4/27,38-(h-32)*2/27) if h<59 else (max(50,55-(h-59)*5/19),36-(h-59)/50)
            px=x*r+dx
            return (px,-d*(1-abs(px/(w*r))**2.5)**.4-.5,b+h)
        for a in range(5):
            oval('Petal',cotton,print_point(3*sin(a*tau/5),3*cos(a*tau/5)),(2,1.6,2) if f else (1.2,1.6,1.2),n=6)
        oval('Star',saffron,print_point(0,0),(2.4,1.6,2.4),n=6)
    layer('Waist')
    waistband(f,fabric,b)
    for s in (-1,1):
        side=str(s)
        e,w=[V(joints[key]['pivot']) for key in ('Forearm'+side,'Cup' if s>0 else 'Palm-1')]
        layer('Sleeve'+side)
        sleeve(s,f,e,fabric,True)
        layer('Forearm'+side)
        pipe('Piping',cream,[e.lerp(w,.77),e.lerp(w,.81)],[15.2*r,14.9*r],n=16)
        x=layer('Thigh'+side)['pivot'][0]
        trousers(s,f,x,b,fabric,True)
        layer('Shin'+side)
        pipe('Sock',cotton,[(x,0,16),(x,0,64)],12)
        loft('Piping',cream,(x,0,0),[(48,22.7,21.7),(52,23.2,22.2)],.9)
        layer('Foot'+side)
        oval('Bed sock',cotton,(x,-13,15),(16,32,15))
        oval('Toe',fabric,(x,-36,12),(15,15,11))


def bedtime_props(root,base):
    for name,color,day in [('Alex',pine,wool),('Mia',rose,olive)]:
        pivot('Brush'+name,base,root)
        pipe('Handle',color,[base+V((0,0,t)) for t in (-18,-14,8,17,33,40)],[2.5,4,3.8,2.2,2,3])
        oval('Tip',color,base+V((0,0,40)),(3.5,2.8,5.3))
        box('Bristles',porcelain,base+V((0,3.5,40)),(6,5,9))
        for label,cloth in [('Fold',color),('Day',day)]:
            pivot(label+name,base,root)
            for i in (-1,1):
                loft('Folded cotton',cloth,base+V((0,0,i*6)),[(-6,26,21),(-4,30,24),(4,30,24),(6,26,21)],.34)
            pipe('Edge',cream, [base+V((-24,-23,5)),base+V((0,-24,5)),base+V((24,-23,5))],1.3)
        pivot('Duvet'+name,base,root)
        # Drape the two sides down to the mattress. Carry a separate
        # rounded fold at the top and a little clearance over the toes.
        def band(start,end,ma,rise):
            rows=[]
            intervals=40 if ma==quilt else 3
            for j in range(intervals+1):
                y=start+(end-start)*j/intervals
                t=(y+191)/366
                # Keep the binding in the hand's reach. Farther down,
                # drape over the shins, with separate humps over the feet.
                toes=.876 if name=='Alex' else .766
                contact=math.exp(-((t-toes)/.107)**2)
                middle=math.exp(-((t-.54)/.161)**2)
                row=[]
                for x in range(-126,127,9):
                    u=abs(x)/126
                    foot=min(1,max(0,(t-.94)/.079))
                    lofted=14*math.exp(-((t-.82)/.12)**2)+7*math.exp(-((t-.12)/.17)**2)
                    z=5+(83+lofted)*(1-u**2.65)*(1-foot**2)
                    z+=2*cos(.14*x+8*t)+2*sin(t*16+u*4)+rise
                    # Support the outside elbow under the cream binding.
                    # The opposite corner remains on its measured grip path.
                    outer=x*(1 if name=='Mia' else -1)
                    arm=math.exp(-((outer-94)/31)**2-((t-.074)/.195)**2)
                    z+=(13 if name=='Mia' else 19)*arm*(1-u**12)
                    if ma==quilt:
                        # Keep the sides down. Tension lines run diagonally
                        # away from each foot and fade towards the middle.
                        ankle=math.exp(-((abs(x)-23)/20)**2)
                        crease=sin(.108*x+11*t+sin(7*t))
                        z+=((8*ankle-2)*contact-8*middle+4*crease*u)*(1-u**3)*(1-foot)
                        z+=6*math.exp(-((t-.22)/.11)**2)*u*(1-u**4)
                    # Turn the foot and side hems into the soft bedding.
                    end_roll=foot**2
                    z+=(6.2+rise+.65*cos(.09*x+8*t)-z)*max(end_roll,u**32)
                    length=y-2*sin(.08*x+2*t)+end_roll*(5+2*cos(.087*x))
                    row.append(base+V((x,-length,z)))
                rows.append(row+[v-V((0,0,10)) for v in reversed(row)])
            rings('Eiderdown',ma,rows)
        band(-191,186,quilt,0)
        band(-194,-161,cream,3)
        band(-158,-152,pine,2)
    pivot('LinenShelf',base,root)
    box('Linen shelf',cream,base,(418,206,8))
    pivot('BrushCup',base,root)
    loft('Stoneware cup',cream,base,[(-22,15,15),(-19,18,18),(22,20,20),(22,17,17),(-15,15,15)])


def household_props(root):
    """Author portable objects in grip space, export one shared kit for the apartment."""
    base = V(root['pivot'])
    aqua = mat('Lagoon enamel', '379f98')
    honey = mat('Marigold', 'f7a932')
    terracotta = mat('Persimmon', 'df6042')
    ink = mat('Blue black', '344653')
    leaf = mat('Basil', '729552')
    # Props are modelled around their grasp points. The mobile exporter
    # combines every detail of one prop into a single moving surface.
    bedtime_props(root,base)
    pivot('Bowl',base,root)
    loft('Mixing bowl',aqua,base,[(-19,18,18),(-17,24,24),(-9,33,33),(6,39,39),(10,40,40)])
    loft('Lip',cream,base,[(8,40,40),(11,41,41),(12,39,39)])
    for side in (-1,1):
        box('Pot ear',ink,base+V((side*45,0,6)),(18,12,6))

    def spoon(name):
        pivot(name,base,root)
        pipe('Handle',coffee,[base+V((-31,0,0)),base+V((13,0,0))],3)
        oval('Spoon',oat,base+V((-35,0,0)),(12,7,3))

    for i in ('A','B'):
        pivot('Plate'+i,base,root)
        loft('Stoneware',porcelain,base,[(0,24,24),(2,29,29),(6,42,42),(8,42,42),(8,39,39),(3,28,28)])
        loft('Seafoam rim',aqua,base,[(6,42.4,42.4),(7,42.5,42.5)])
        spoon('Spoon'+i)
    pivot('Rack',base,root)
    # Compact pull-out dishwasher with a stainless rim and wire basket.
    box('Inset',ink,base+V((0,-54,-31)),(210,7,86))
    box('Brushed panel',stone,base+V((0,-59,-38)),(207,4,66))
    box('Pull',coffee,base+V((0,-64,-13)),(95,10,7))
    for x in (74,86):
        oval('Status',aqua,base+V((x,-59,3)),(3,3,3))
    for x in range(-95,100,10):
        box('Wire',ink,base+V((x,0,-2)),(2,104,3))
    for y in (-40,0,40):
        box('Brace',stone,base+V((0,y,-5)),(200,3,4))
    pivot('FoodA',base,root)
    oval('Porridge',honey,base+V((0,0,12)),(36,36,4))
    for i in range(9):
        a = i * 2.4
        oval('Fruit', (terracotta,leaf,porcelain)[i%3],base+V(((i+4)*2*cos(a),(i+4)*2*sin(a),15)),(5,4,3),n=8)
    spoon('Spoon')
    pivot('Paper',base,root)
    for s in (-1,1):
        p=base+V((s*34,0,0))
        box('Fold',porcelain,p,(68,2,88))
        # Print both sides of the spread. Readable from either room wall.
        for face_side in (-1,1):
            box('Masthead',ink,p+V((0,face_side*1.1,31)),(56,.5,7))
            box('Picture',aqua if s<0 else terracotta,p+V((-13,face_side*1.1,7)),(27,.5,24))
            for i in range(10):
                short = i<5
                box('Columns',ink,p+V((16 if short else 0,face_side*1.1,19-5.7*i)),(21 if short else 55,.6,1.8))
    pivot('Laptop',base,root)
    box('Keyboard',stone,base,(115,72,5))
    box('Keys',ink,base+V((0,-5,3)),(102,40,2))
    for i in range(4):
        box('Key row',sage,base+V((0,-18+9*i,4)),(98,6,.8))
    lid=base+V((0,-42,38))
    box('Lid',ink,lid,(116,5,77),rot=(.18,0,0))
    box('Screen',aqua,lid+V((0,3,0)),(106,2,66),rot=(.18,0,0))
    for i in range(4):
        box('Text',porcelain,lid+V((-14,1+i*1.6,20-9*i)),(38+i*7,1,3),rot=(.18,0,0))
    oval('Logo',porcelain,lid+V((0,-3,0)),(8,1,8),n=10)
    pivot('BroomHandle',base+V((0,0,36)),root)
    pipe('Ash handle',rust,[base+V((0,0,32)),base+V((0,0,392))],5)
    pivot('Broom',base,root)
    box('Bristles',honey,base+V((0,0,17)),(112,38,33))
    box('Head',aqua,base+V((0,0,36)),(114,40,14))
    for i in range(-4,5):
        box('Bristle',oat,base+V((11*i,-19,16)),(3,3,29))
    pivot('Can',base,root)
    loft('Watering can',aqua,base,[(-42,30,30),(-38,32,32),(13,31,31),(16,28,28)])
    pipe('Handle',aqua,[base+V((0,20,7)),base+V((0,50,18)),base+V((0,55,-14)),base+V((0,23,-30))],6)
    pipe('Spout',aqua,[base+V((0,-25,-23)),base+V((0,-90,26))],[12,5])
    oval('Rose',gold,base+V((0,-90,26)),(12,7,10))
    pivot('Book',base,root)
    for s in (-1,1):
        p=base+V((s*25,0,0))
        box('Linen cover',aqua,p,(51,6,70))
        box('Ivory pages',cream,p+V((0,5,0)),(48,6,65))
        box('Gold rule',gold,p+V((0,-3,14)),(34,2,3))
        box('Title',gold,p+V((0,-3,6)),(25,2,2))
        for i in range(8):
            box('Type',sage,p+V((0,8,21-6*i)),(33,1.5,1.6))
    box('Spine',coffee,base,(5,8,70))
    box('Bookmark',honey,base+V((12,3,-33)),(6,2,21))
    pivot('Phone',base,root)
    box('Phone',ink,base,(22,5,41))
    box('Glass',aqua,base+V((0,3,0)),(19,2,36))
    oval('Lens',gold,base+V((6,-3,14)),(4,2,4))
    pivot('Sketchpad',base,root)
    box('Drawing board',coffee,base,(94,7,111))
    box('Watercolour paper',cream,base+V((0,4,0)),(89,3,106))
    for j in range(6):
        oval('Flower',terracotta,base+V((18*cos(j*tau/6),6,18*sin(j*tau/6))),(12,2,12))
    oval('Heart',honey,base+V((0,7,0)),(11,2,11))
    pivot('Pencil',base,root)
    pipe('Pencil',honey,[base+V((-18,0,0)),base+V((28,0,0))],2.7)


def household_effects(root):
    # These effects are animated independently on both characters.
    base = V(root['pivot'])
    cloud = mat('Steam', 'e8f6f7')
    pivot('Drops',base,root)
    for j in range(9):
        oval('Droplet',cloud,base+V((7*sin(j*4),-j*3,-j*11)),(2.4,2.4,4),n=6)
    pivot('Steam',base,root)
    # Concentric translucent shells with feathered edges and a milky core.
    # The figure is fully dressed at every frame, including interruptions.
    for i in range(5):
        oval('Mist',cloud,base,(96+i*24,96+i*24,138+i*22),n=24)
    pivot('Suds',base,root)
    for i in range(13):
        a=i*2.4
        p=base+V((138*cos(a),118*sin(a),70+(i*47)%140))
        size=11+4*(i%4)
        oval('Soap',cloud,p,(size,)*3,n=10)
        oval('Glint',porcelain,p+V((0,-size*.7,size*.6)),(size*.34,)*3,n=8)


def human(f):
    global parent
    b = 108 if sitting else (210 if f else 240)
    h = HEAD['mia' if f else 'alex']['eyes'] if mobile else b+(247 if f else 288)
    r = .84 if f else 1
    coat, cuff, pants = (olive,ochre,chocolate) if f else (wool,rib,espresso)
    root = pivot('Body',(0,0,b+35))
    chest = pivot('Chest',(0,0,b+35),root) if mobile else root
    if f:
        autumn_jacket(b)
    else:
        quarter_zip(b)
    if mobile:
        shape_yoke(f,h)
    # Approximate the paired occipital condyles below and behind the ears.
    # Rotate about the skull base, leaving the chin free of the neck.
    pivot('Head',(0,0,h-HEAD['pivotBelowEyes']),chest)
    face(f,h)
    if sitting:
        oval('Seat',pants,(0,-5,130),(57*r,50,24))
        cup = (3,-118,184) if f else (0,-121,164)
        parent=root
        coffee_cup(cup)
    for s in (-1,1):
        shoulder = (s*(46 if mobile else 43)*r,-4,b+(180+(SHOULDER_RISE if mobile else 0))*r)
        if mobile:
            # Keep the cap in the same deforming surface as the armhole.
            parent=joints['Pullover' if f else 'Blazer']
            oval('Shoulder cap',coat,(s*40*r,0,shoulder[2]-5*r),(19*r,14*r,16*r))
        arm=pivot('Sleeve'+str(s),shoulder,chest)
        if sitting:
            elbow = V((s*(49 if f else 72),-46,b+90))
            pipe('Sleeve',coat,[shoulder,(s*53*r,-11,b+162*r),(s*62*r,-32,b+133*r),elbow],
                 [13*r,19*r,20*r,19*r],n=angular)
            oval('Elbow',coat,elbow,(20*r,20*r,19*r))
            x,y,z=cup
            wrist=V((x+s*26,y+4,z+21))
            pipe('Sleeve',coat,[elbow,elbow.lerp(wrist,.24)+V((0,0,4)),elbow.lerp(wrist,.7),wrist],
                 [19*r,21*r,16*r,13*r],n=angular)
            pipe('Cuff',cuff,[elbow.lerp(wrist,.91),wrist],[16*r,14*r],n=angular)
            hands(s,f,x,y,z)
        elif f:
            jacket_sleeve(s,arm,b,(s*62*r,0,b+102*r+(elbow_rise(r) if mobile else 0)))
        else:
            elbow=(s*62,0,b+102+(elbow_rise(1) if mobile else 0))
            if mobile:
                sleeve(s,False,elbow,coat)
            else:
                loft('Sleeve',coat,shoulder,[(-95,5,6,s*19,4),(-91,12,13,s*19,4),
                     (-84,16,17,s*19,4),(-76,17,18,s*19,4),(-58,18,20,s*18,3),
                     (-34,20,22,s*14,2),(-14,21,23,s*10,1),(0,20,21,s*7),
                     (10,16,17,s*5),(16,10,10,s*3),(19,4,4)],n=16 if mobile else 36)
            pivot('Forearm'+str(s),elbow,arm)
            ox=s*62
            if not mobile:
                loft('Cuff',coat,(ox,0,b+102),[(-74,13.4,14,0,-14),(-70,15,15,0,-14),(-61,15,16,0,-13),
                    (-42,17,18,s*2,-10),(-34,17,18,s*2,-9),(-25,17.5,18,s,-7),
                    (-16,17.8,18,0,-4),(-9,17.6,18,0,-2),(-4,17.4,18,0,-1),
                    (5,16,16),(12,11,12),(16,4,5)],n=16 if mobile else 36)
            edge=48 if mobile else 26
            fluting(loft('Rib cuff',rib,(ox,-13,b+edge),[(-2,12,12),(1,14,14),(16,15,15),(18,14,14)],n=60),20,.022)
            if mobile:
                pipe('Forearm',skin,[(ox,-16,b+22),(ox,-13,b+53)],[8.5,11],n=14)
            if mobile:
                mobile_hand(s,ox,-16,b+11,False)
                if s==1:
                    cp=(ox,-48,b+4)
                    pivot('Mug',cp,parent)
                    coffee_cup(cp)
            elif s==1:
                cp=(ox,-48,b+4)
                pipe('Wrist',skin,[(ox,-14,cp[2]+26),(ox+16,-36,cp[2]+19)],9)
                pivot('Cup',(ox+16,-36,cp[2]+19),parent)
                hands(1,False,*cp)
                coffee_cup(cp)
            else:
                oval('Hand',skin,(ox,-16,b+11),(9,12,18))
                oval('Thumb',skin,(ox+6,-25,b+14),(5,6,10))
        parent=root
        if sitting:
            knee=(s*(26 if f else 59)+(5 if f else 0),-100,157 if f else 163)
            start=(s*(24 if f else 35),-5,144)
            pipe('Seated thigh',pants,[start,V(start).lerp(V(knee),.6),knee],[33,31,25 if f else 28],n=angular)
            oval('Knee',pants,knee,(25 if f else 28,25,26))
            ankle=((-2 if s==-1 else 69) if f else s*49,-112 if s==-1 else -97,19)
            cuffX = (-12 if s==-1 else 48) if f else s*62
            cuffZ = (66 if s==-1 else 89) if f else 68

            leg=loft('Draped trouser',pants,(cuffX,-101,cuffZ),[(0,29 if f else 27,28),(4,29 if f else 27,28),
                (49,27,29,(knee[0]-cuffX)*.53),(knee[2]-cuffZ-4,25 if f else 28,27,knee[0]-cuffX),
                (knee[2]-cuffZ+14,21,21,knee[0]-cuffX),(knee[2]-cuffZ+25,8,11,knee[0]-cuffX)],.88)
            pipe('Ankle',skin2 if f else skin,[ankle,(cuffX,-103,cuffZ+17)],[8,12])
            # Roll the cuff around the same tilted trouser leg.
            layers=[leg]
            if f:
                shift=knee[0]-cuffX
                layers.append(loft('Folded turnup',turnup,(cuffX,-101,cuffZ),
                    [(-1,29,28),(0,30,29),(15,30,29.5,shift*.15),(17,29,28.5,shift*.17)],.88))
            for layer in layers:
                for v in layer.data.vertices:
                    c = v.co
                    lift = max(0,1-c.z/64)
                    c.z -= lift*((c.y+28)*.30 + (-c.x*.22 if f and s>0 else 0))
            if not f:
                pipe('Turnup',espresso,[(cuffX+27*cos(i*pi/20),-101-28*sin(i*pi/20),
                        cuffZ+11-6*(1-sin(i*pi/20))) for i in range(21)],.6)
            shoe(ankle[0],ankle[1],(-.07 if s<0 else 1.10) if f else s*.78,f)
        elif f:
            pleated_trousers(s,s*24,b,root)
        else:
            x=s*29
            thigh=pivot('Thigh'+str(s),(x,0,b+32),root)
            if mobile:
                trousers(s,False,x,b,pants)
            else:
                loft('Trouser',pants,(x,0,b),[(-b*.45,24,24),(-68,26,27),(-25,27,29),
                     (-6,26,28,-s*4),(8,24,27,-s*6),(42,22,25,-s*7)],.9)
            pivot('Shin'+str(s),(x,0,b*.58),thigh)
            if not mobile:
                loft('Trouser hem',pants,(x,0,0),[(57,27,24),(64,27,24),(b*.56,24,24),(b*.63,22,22)],.9)
            pipe('Ankle',skin,[(x,0,22),(x,0,77)],8.7)
            pivot('Foot'+str(s),(x,0,18),parent)
            shoe(x,0,s*.12,False)
    if mobile:
        for s in ('-1','1'):
            for joint,link in [('Forearm','Sleeve'),('Shin','Thigh')]:
                pivot('Fold '+joint+s,joints[joint+s]['pivot'],joints[link+s])
            pivot('Cuff'+s,joints['Forearm'+s]['pivot'],joints['Sleeve'+s])
        pivot('Waist',(0,0,b+32),root)
        waistband(f,pants,b)
        nightwear(f,b,h)
        shape_yoke(f,h,night=True)
        if not f:
            household_props(root)
        household_effects(root)
    parent = None
    return root


def fleece(name,ma,p,r,tilt=0):
    # Short curled clumps follow the underlying ellipsoid, down to the paws.
    rot=(0,tilt,0)
    ob=oval(name,ma,p,r,rot,n=(20 if max(r)>17 else 14) if mobile else 56)
    for v in ob.data.vertices:
        v.co *= rand.uniform(.964,1.036) if mobile else rand.uniform(.977,1.023)
    # On a phone the fleece reads as one soft rippled silhouette.
    if mobile:
        return
    rows = []
    tris = []
    for _ in range(round(sum(r)**2 * .68)):
        a,b = rand.uniform(0,tau),rand.uniform(-1,1)
        c = math.sqrt(1-b*b)
        normal=V((cos(a)*c,sin(a)*c,b))
        center=V([normal[i]*r[i] for i in range(3)])
        radius=rand.uniform(.88,1.7)
        u=normal.orthogonal().normalized()
        v=normal.cross(u)
        j=len(rows)
        n=7
        rows.append(center+normal*radius*.93)
        for k in range(n):
            angle=k*tau/n
            rows.append(center+(u*(1.15*cos(angle))+v*sin(angle))*radius-normal*radius*.4)
            tris.append((j,j+1+k,j+1+(k+1)%n))
    mesh(name+' curls',ma,rows,tris,p,rot,smooth=False)


def puppy():
    global parent
    z=108 if sitting else 0
    front=-17 if sitting else -32
    root=pivot('Body',(0,0,z+40))
    if sitting:
        fleece('Haunches',fur,(0,7,z+25),(30,24,24))
        fleece('Chest',fur,(0,0,z+45),(22,20,28))
    else:
        fleece('Trunk',fur,(0,0,45),(23,44,23))
        fleece('Chest',fur,(0,-26,52),(22,23,24))
    for s in (-1,1):
        for back in (False,True):
            x=s*((23 if back else 12) if sitting else 12)
            y=(7 if sitting else 27) if back else front
            joint=pivot(('Rear' if back else 'Front')+str(s),(x,y,z+43),root)
            fleece('Leg',fur,(x,y,z+22),(10,12,22),s*.03)
            pivot('Paw'+joint.name,(x,y,z+10),joint)
            fleece('Paw',fur,(x,y-3,z+9),(11,14,9))
    y=front+9
    pivot('Head',(0,y,z+63),root)
    fleece('Ruff',fur,(0,y,z+81),(24,23,26))
    fleece('Topknot',fur,(0,y,z+102),(22,22,18))
    for s in (-1,1):
        pivot('Ear'+str(s),(s*18,y,z+94),joints['Head'])
        fleece('Long ear',curls,(s*26,y,z+78),(13,16,23),-s*.53)
        parent=joints['Head']
        oval('Bright eye',jet,(s*10.4,y-20,z+95),(2.3,2.4,2.6))
        oval('Glint',porcelain,(s*10.4-.8,y-22.2,z+96),(.59,.5,.59),n=8)
    fleece('Muzzle',fur,(0,y-19,z+81),(18,15,14))
    oval('Nose',nose,(0,y-31,z+92),(8.2,5.7,5.2))
    pipe('Mouth',collar,[(0,y-34,z+90),(0,y-34,z+84)],.52)
    parent=root
    loft('Collar',collar,(0,y+3,z),[(60,21,22),(66,21,22)])
    oval('Medallion',gold,(0,y-20,z+60),(3.8,1.6,4.6))
    pivot('Tail',(0,25,z+46),root)
    pipe('Tail',fur,[(0,24,z+42),(0,46,z+50),(0,51,z+65)],[6,7,6])
    fleece('Pom',biscuit,(0,52,z+68),(10,11,11))
    parent=None
    return root


def studio():
    global col
    col=bpy.data.collections.new('Studio')
    S.collection.children.link(col)
    if sitting:
        box('Limestone seat',stone,(218,1,54),(1700,148,108),1.6)
    box('Floor',backdrop,(220,0,-8),(4500,3500,16),0)
    box('Background',backdrop,(220,284,600),(4500,8,1900),0)
    S.world=bpy.data.worlds.new('Daylight')
    S.world.node_tree.nodes['Background'].inputs[0].default_value=(1,.883,.77,1)
    S.world.node_tree.nodes['Background'].inputs[1].default_value=.75
    def area(name,p,power,diameter,hue):
        data=bpy.data.lights.new(name,'AREA')
        data.energy=power
        data.shape='DISK'
        data.size=diameter
        data.color=hue
        light=place(name,data,p)
        light.rotation_euler=(V((210,0,217))-V(p)).to_track_quat('-Z','Y').to_euler()
    area('Softbox',(-155,-422,690),3120000,420,(1,.91,.81))
    area('Bounce',(558,-340,390),1950000,420,(1,.86,.75))
    area('Hair light',(495,146,622),3800000,250,(1,.91,.82))
    data=bpy.data.cameras.new('Portrait')
    camera=place('Portrait',data)
    S.camera=camera
    data.type='ORTHO'
    data.clip_end=6000
    data.ortho_scale=546 if sitting else 694
    target=V((218,0,234) if sitting else (0,0,273))
    camera.location=target+V((0,-2600,54) if sitting else (870,-2600,800))
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
    S.render.engine='CYCLES'
    S.cycles.samples=36 if final else 5
    S.cycles.use_denoising=True
    S.cycles.max_bounces=4
    S.render.resolution_x,S.render.resolution_y=(1308,1638) if sitting else (1560,1560)
    S.render.resolution_percentage=100 if final else 50
    S.view_settings.view_transform='AgX'
    S.view_settings.look='AgX - Medium High Contrast'
    S.view_settings.exposure=-.01
    S.render.filepath=str((out if final else work)/('portrait.png' if sitting else 'standing.png'))
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type=='VIEW_3D':
                a.spaces.active.region_3d.view_perspective='CAMERA'
                a.spaces.active.clip_end=6000
                a.spaces.active.overlay.show_overlays=False
                a.spaces.active.shading.color_type='MATERIAL'
    if final:
        bpy.ops.wm.save_as_mainfile(filepath=str(out/('household.blend' if sitting else 'standing.blend')),compress=True)
    bpy.ops.render.render(write_still=True)


def characters():
    global col
    for i,name in enumerate(('Alex','Mia','Maple')):
        joints.clear()
        col=bpy.data.collections.new(name)
        S.collection.children.link(col)
        root=puppy() if i==2 else human(i==1)
        if mobile:
            sys.path.insert(0,str(Path(__file__).parent))
            from household_motion import export
            export(name,root,i,col,joints)
        else:
            root.location.x+=(129,263,354)[i] if sitting else (-172,48,244)[i]
            if not sitting:
                sys.path.insert(0,str(Path(__file__).parent))
                from household_motion import portrait_motion
                portrait_motion(joints,i)
                root.rotation_euler.z=(-.08,.04,.3)[i]
                if i==2:
                    root.scale=(1.34,)*3
                    root.location.z*=1.34
    if not mobile:
        studio()


if __name__ == '__main__':
    characters()

