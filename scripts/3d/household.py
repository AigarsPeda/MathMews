"""Build Maple and the portable household objects. The people come from cafe_models.py.

blender -b --factory-startup --python-exit-code 1 -P scripts/3d/household.py
"""
import math
import random
import sys
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).parent))
from household_motion import export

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


def linear(hexcode):
    return [((int(hexcode[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4)] + [1]


def mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.diffuse_color = linear(rgb)
    return m


# The folded clothes match the outfits in cafe_models.py.
blazer = mat('Blazer', '50555e')
sweater = mat('Sweater', 'f0dbbf')
pyjamas = {'Alex': mat('Slate pyjamas', '596368'), 'Mia': mat('Clay pyjamas', 'af7768')}
sage = mat('Olive facing', '50524a')
oat = mat('Almond knit', 'cdbba6')
cream = mat('Salt knit', 'f4e3cc')
rust = mat('Cinnamon wool', 'c07956')
porcelain = mat('Milk', 'fff3dc')
gold = mat('Brushed gold', 'edb463')
jet = mat('Pet eyes', '160f11')
nose = mat('Soft black', '221c1d')
coffee = mat('Coffee', '563729')
fur = mat('Apricot fleece', 'bd7954')
curls = mat('Toffee', 'a76443')
biscuit = mat('Biscuit', 'df9965')
collar = mat('Cocoa collar', '362620')
leather = mat('Vanilla leather', 'f6ead7')
stone = mat('Limestone', 'cbb29d')
pine = mat('Juniper poplin', '236568')
rose = mat('Rose poplin', 'cf6b76')
quilt = mat('Cloud quilt', '99bcbc')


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
    n = n or 12
    k = max(4, n//2)
    a,b,c = r
    rows = []
    for j in range(k+1):
        lat = (j/k - .5)*(pi-.002)
        rows.append([(a*cos(t*tau/n)*cos(lat),b*sin(t*tau/n)*cos(lat),c*sin(lat)) for t in range(n)])
    return rings(name,ma,rows,p,rot)


def signpow(x, power):
    return math.copysign(abs(x)**power, x)


# Each section controls height, width, depth, then offset.
def loft(name, ma, p, sections, power=1, rot=(0,0,0), n=0):
    profiles = [(*s, *([0]*(5-len(s)))) for s in sections]
    n = n or 12
    rows = []
    for z,a,b,x,y in profiles:
        rows.append([(x+a*signpow(cos(t*tau/n),power),y+b*signpow(sin(t*tau/n),power),z) for t in range(n)])
    return rings(name,ma,rows,p,rot)


def pipe(name, ma, points, r, n=0):
    n = n or 6
    line = [(*p, r if isinstance(r,(int,float)) else r[i]) for i,p in enumerate(points)]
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


def box(name, ma, p, size, rot=(0,0,0)):
    a,b,c = [d*.5 for d in size]
    ob = rings(name,ma,[[(-a,-b,z),(a,-b,z),(a,b,z),(-a,b,z)] for z in (-c,c)],p,rot)
    return ob


def bedtime_props(root,base):
    for name,color,day in [('Alex',pine,blazer),('Mia',rose,sweater)]:
        pivot('Brush'+name,base,root)
        pipe('Handle',color,[base+V((0,0,t)) for t in (-18,-14,8,17,33,40)],[2.5,4,3.8,2.2,2,3])
        oval('Tip',color,base+V((0,0,40)),(3.5,2.8,5.3))
        box('Bristles',porcelain,base+V((0,3.5,40)),(6,5,9))
        for label,cloth in [('Fold',pyjamas[name]),('Day',day)]:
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
    pivot('Mug',base,root)
    loft('Paper cup',porcelain,base,[(0,12,12),(1,12.5,12.5),(42,16.3,16.3),(43,16.3,16.3)])
    loft('Kraft band',oat,base,[(9,13.7,13.7),(27,15.4,15.4)])
    loft('Sip lid',leather,base,[(41,17,17),(43,17.4,17.4),(44,16,16),(46,15,15),(47,14,14)])
    oval('Sip',coffee,base+V((0,13,47)),(3,1,.25))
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


def fleece(name,ma,p,r,tilt=0):
    # On a phone the fleece reads as one soft rippled silhouette.
    rot=(0,tilt,0)
    ob=oval(name,ma,p,r,rot,n=20 if max(r)>17 else 14)
    for v in ob.data.vertices:
        v.co *= rand.uniform(.964,1.036)


def puppy():
    global parent
    front=-32
    root=pivot('Body',(0,0,40))
    fleece('Trunk',fur,(0,0,45),(23,44,23))
    fleece('Chest',fur,(0,-26,52),(22,23,24))
    for s in (-1,1):
        for back in (False,True):
            x=s*12
            y=27 if back else front
            joint=pivot(('Rear' if back else 'Front')+str(s),(x,y,43),root)
            fleece('Leg',fur,(x,y,22),(10,12,22),s*.03)
            pivot('Paw'+joint.name,(x,y,10),joint)
            fleece('Paw',fur,(x,y-3,9),(11,14,9))
    y=front+9
    pivot('Head',(0,y,63),root)
    fleece('Ruff',fur,(0,y,81),(24,23,26))
    fleece('Topknot',fur,(0,y,102),(22,22,18))
    for s in (-1,1):
        pivot('Ear'+str(s),(s*18,y,94),joints['Head'])
        fleece('Long ear',curls,(s*26,y,78),(13,16,23),-s*.53)
        parent=joints['Head']
        oval('Bright eye',jet,(s*10.4,y-20,95),(2.3,2.4,2.6))
        oval('Glint',porcelain,(s*10.4-.8,y-22.2,96),(.59,.5,.59),n=8)
    fleece('Muzzle',fur,(0,y-19,81),(18,15,14))
    oval('Nose',nose,(0,y-31,92),(8.2,5.7,5.2))
    pipe('Mouth',collar,[(0,y-34,90),(0,y-34,84)],.52)
    parent=root
    loft('Collar',collar,(0,y+3,0),[(60,21,22),(66,21,22)])
    oval('Medallion',gold,(0,y-20,60),(3.8,1.6,4.6))
    pivot('Tail',(0,25,46),root)
    pipe('Tail',fur,[(0,24,42),(0,46,50),(0,51,65)],[6,7,6])
    fleece('Pom',biscuit,(0,52,68),(10,11,11))
    parent=None
    return root


def collection(name):
    global col
    joints.clear()
    col=bpy.data.collections.new(name)
    S.collection.children.link(col)


if __name__ == '__main__':
    collection('Alex')
    kit=pivot('Body',(0,0,275))
    household_props(kit)
    export('Alex',kit,0,col,joints,bake=False)
    collection('Maple')
    # The game looks these two joints up as Body.002 and Head.002.
    for name in ('Head','Head.001','Body.001'):
        bpy.data.objects.new(name,None)
    export('Maple',puppy(),2,col,joints)
