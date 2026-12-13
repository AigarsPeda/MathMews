"""Smoked walnut kitchen. All three units share the same toe, worktop and cornice."""
import math

import bpy
import numpy as np

from interior_details import project, veneer
from living_room import loft, turned
from modern_living import fabric
from room_finishes import rgb, texture_material

INK = '282629'
SHADOW = '372A26'


def metal(h):
    return h['material']('Satin steel', 'B5B2AF', roughness=.32, metallic=.54)


def lathe(h, name, loc, shade, profile):
    def point(a, z, r):
        return r*math.cos(a), r*math.sin(a), z
    obj = loft(h, name, loc, shade, profile, 40, point)
    for face in obj.data.polygons[-2:]:
        face.use_smooth = False
    project(obj)
    return obj


def walnut(h):
    wood = veneer('795D50', .87)

    def panel(name, loc, dims):
        piece = h['box'](name, loc, dims, wood, .012)
        project(piece, (2, 0) if dims[0] > dims[1] else (2, 1))
        return piece
    return panel


def unit(h, width, pantry=False):
    box, panel = h['box'], walnut(h)
    box('Inset plinth', (0,.055,.05), (width-.08,.87,.10), SHADOW, .008)
    box('Cabinet floor', (0,.02,.125), (width-.02,.99,.05), SHADOW, .006)
    box('Back', (0,.504,.635), (width-.03,.072,1.08), SHADOW, .005)
    for side in (-1,1):
        panel('Walnut gable', (side*(width/2-.022),.02,.627), (.044,1.04,1.07))
    box('Finger rail', (0,-.458,1.128), (width-.05,.054,.096), INK, .005)

    bottom = 1.232 if pantry else 2.035
    front = -.458 if pantry else -.042
    height = 3.04-bottom
    box('Upper shadow line', (0,(front+.54)/2,bottom+height/2),
        (width-.024,.54-front,height-.026), SHADOW, .005)
    for side in (-1,1):
        panel('End panel', (side*(width/2-.014), (front+.54)/2, bottom+height/2),
              (.028,.54-front,height))
        panel('Matched upper leaf', (side*width/4,front-.029,bottom+height/2),
              (width/2-.016,.058,height-.008))
    panel('Top edge', (0,(front+.49)/2,3.051), (width,.59-front,.026))
    if not pantry:
        # A continuous row of narrow vertical tiles behind the appliances.
        box('Grout', (0,.518,1.63), (width,.044,.81), 'AFABA3', .004)
        count = round(width/.094)
        for i in range(count):
            x = ((i+.5)/count-.5)*width
            box('Kit kat tile', (x,.488,1.63), (width/count-.005,.024,.81),
                ['ECE7DC','E8E2DA','E2DFD9'][i%3], .005)
        box('Undercabinet light', (0,.105,2.025), (width-.13,.035,.02), 'FFF3DA', .005)
    return panel


def cooker(h):
    box, cyl, steel = h['box'], h['cylinder'], metal(h)
    unit(h, 1.42)
    box('Oven lining', (0,.365,.547), (1.32,.19,.84), INK, .014)
    for z in (.36,.65):
        box('Oven rack', (0,-.062,z), (1.28,.75,.028), steel, .01)
    box('Oven front', (0,-.49,.527), (1.31,.064,.85), steel, .014)
    box('Oven black glass face', (0,-.526,.557), (1.23,.019,.686), INK, .008)
    box('Oven window', (0,-.538,.503), (1.025,.009,.42), '454344', .004)
    for side in (-1,1):
        box('Oven handle mount', (side*.494,-.57,.84), (.035,.087,.036), steel, .009)
    box('Slim oven handle', (0,-.617,.84), (1.145,.052,.044), steel, .016)
    box('Brushed fascia', (0,-.478,1.059), (1.32,.109,.195), steel, .009)
    box('Oven clock display', (0,-.537,1.054), (.23,.02,.088), '252729', .005)
    for x in (-.516,-.345,-.185,.185,.345,.516):
        cyl('Knob', (x,-.561,1.058), .058,.069, INK, rotation=(math.pi/2,0,0))
        cyl('Dial', (x,-.596,1.058), .048,.011, steel, rotation=(math.pi/2,0,0))
        box('Index', (x,-.604,1.084), (.006,.005,.033), INK, .002)
    box('Hob rim', (0,0,1.189), (1.42,1.08,.082), steel, .009)
    box('Black glass hob', (0,-.03,1.235), (1.35,.96,.022), '232224', .009)
    for x in (-.335,.335):
        for y in (-.265,.19):
            r = .127 if x*y > 0 else .094
            cyl('Burner', (x,y,1.256), r, .024, steel)
            h['torus']('Burner ring', (x,y,1.275), r-.012, .012, '676365')
            cyl('Cap', (x,y,1.281), r-.035, .031, INK)
            for i in range(4):
                a = math.pi*(.25+i*.5)
                box('Pan rest', (x+.162*math.cos(a),y+.162*math.sin(a),1.278),
                    (.14,.024,.065), '4A4644', .008).rotation_euler.z = a
    box('Extractor', (0,.123,1.973), (1.34,.69,.124), INK, .012)
    box('Extractor lip', (0,-.209,1.969), (1.36,.059,.11), steel, .008)
    for i in range(4):
        box('Hood control', (.309+i*.055,-.24,1.967), (.025,.01,.024), INK, .004)


def sink(h):
    box, cyl, steel = h['box'], h['cylinder'], metal(h)
    panel = unit(h, 1.56)
    for side in (-1,1):
        panel('Handleless sink cabinet door', (side*.39,-.514,.61), (.762,.05,.996))
        box('Counter cheek', (side*.625,0,1.193), (.31,1.08,.074), SHADOW, .003)
        box('Sink rim', (side*.46,-.069,1.232), (.052,.708,.024), steel, .006)
        box('Basin side', (side*.447,-.069,1.101), (.034,.66,.264), steel, .006)
    for y,d in ((-.465,.15),(.396,.288)):
        box('Counter edge', (0,y,1.193), (.94,d,.074), SHADOW, .003)
    for y in (-.39,.252):
        box('Sink rim', (0,y,1.232), (.916,.057,.024), steel, .006)
        box('Basin wall', (0,y,1.101), (.88,.046,.263), steel, .004)
    box('Basin', (0,-.069,.98), (.895,.68,.045), steel, .019)
    cyl('Drain', (0,.065,1.005), .068,.008, INK)
    cyl('Strainer', (0,.065,1.011), .044,.009, steel)
    cyl('Mixer base', (0,.379,1.264), .066,.079, steel)
    cyl('Tap', (0,.379,1.443), .028,.392, steel)
    box('Spout', (0,.195,1.625), (.055,.412,.055), steel, .014)
    cyl('Aerator', (0,.018,1.588), .029,.051, steel)
    box('Lever', (.067,.379,1.344), (.116,.03,.021), steel, .008)
    cyl('Handle', (.12,.379,1.401), .014,.13, steel)


def pantry(h):
    panel = unit(h, 1.58, pantry=True)
    h['box']('Pantry counter', (0,0,1.193), (1.58,1.08,.074), SHADOW, .005)
    for x in (-.395,.395):
        panel('Handleless kitchen drawer', (x,-.514,.609), (.772,.052,.996))


def island(h):
    # A bent sheet. Both edges share a concentric pair of quarter circles
    # with the flat landing surface between them.
    rng = np.random.default_rng(42)
    grain = rng.normal(0,.031,(128,256)) - .33*(rng.random((128,256)) < .033)
    stone = texture_material('Salt quartz', rgb('EFECEA')+grain[:,:,None], grain, .46)
    box = h['box']
    project(box('Thick stone worktop', (0,0,1.188), (2.60,1.32,.084), stone, 0))
    for side in (-1,1):
        verts, faces = [], []
        line = [(1.48,0,1.396,0)]
        for t in np.linspace(0,math.pi/2,13):
            line.append((1.3+.18*math.cos(t),1.05+.18*math.sin(t),
                         1.3+.096*math.cos(t),1.05+.096*math.sin(t)))
        for j,(x,z,u,v) in enumerate(line):
            verts.extend([(side*x,-.66,z),(side*x,.66,z),(side*u,.66,v),(side*u,-.66,v)])
            if j:
                for k in range(4):
                    a, b = 4*(j-1)+k, 4*(j-1)+(k+1)%4
                    faces.append((a,b,b+4,a+4))
        faces.append((3,2,1,0))
        mesh = bpy.data.meshes.new('Waterfall')
        mesh.from_pydata(verts, [], [f if side>0 else f[::-1] for f in faces])
        mesh.update()
        for i,face in enumerate(mesh.polygons):
            face.use_smooth = i<len(faces)-1 and i%2==0
        part = bpy.data.objects.new('Waterfall',mesh)
        bpy.context.collection.objects.link(part)
        project(h['finish'](part,'Waterfall',stone))
    panel = walnut(h)
    box('Recessed base', (0,.137,.064), (2.68,.78,.128), SHADOW, .01)
    box('Inset cabinet', (0,.12,.58), (2.772,.916,.99), SHADOW, .014)
    panel('Top filler', (0,.098,1.103), (2.59,.879,.098))
    for col in (-1,0,1):
        panel('Bar panel', (col*.92,-.354,.563), (.909,.046,.944))
        for z in (.33,.81):
            panel('Cutlery drawer', (col*.92,.603,z), (.901,.057,.459))


def stool(h):
    cloth = fabric('tweed','514C4C',32)
    lathe(h,'Rounded bar stool seat',(0,0,0),cloth,
          [(.645,.255),(.66,.298),(.698,.334),(.749,.337),(.784,.31),(.80,.23)])
    h['cylinder']('Seat pan', (0,0,.64), .251,.048, INK)
    for a in (-1,1):
        for b in (-1,1):
            turned(h,'Tube',(a*.268,b*.268,.003),(a*.17,b*.17,.648),.014,.016,INK)
        for x,y in ((1,0),(0,1)):
            turned(h,'Foot rail',((a*x-y)*.238,(a*y-x)*.238,.201),
                   ((a*x+y)*.238,(a*y+x)*.238,.201),.012,.012,INK)


def utensils(h):
    lathe(h,'Ceramic pot',(0,0,0),'DED7CD',[(0,.119),(.019,.14),(.32,.147),
          (.332,.141),(.332,.124),(.31,.123),(.053,.108)])
    for i,(x,y,angle) in enumerate([(-.107,.018,-.22),(.031,.071,.07),(.099,-.044,.25)]):
        pivot = h['empty']('Utensil', (x,y,.369))
        pivot.rotation_euler = (y*.7,angle,i*.52-.55)
        h['cylinder']('Grip', (0,0,-.058), .018,.464, INK, pivot)
        if i==1:
            h['sphere']('Spoon', (0,0,.225), (.076,.027,.118), INK,pivot)
        else:
            h['box']('Spatula', (0,0,.17), (.115,.03,.06), INK,.012,pivot)
            h['box']('Spatula tip', (0,0,.31), (.147,.032,.043), INK,.014,pivot)
            for k in (-1.5,-.5,.5,1.5):
                h['box']('Slotted blade', (k*.035,0,.24), (.022,.024,.14), INK,.007,pivot).rotation_euler.y=k*.067


def jar(h):
    lathe(h,'Canister',(0,0,0),'676160',[(0,.098),(.013,.113),(.174,.113),(.215,.106)])
    h['cylinder']('Lid',(0,0,.229),.131,.061,INK)


def pendant(h):
    lathe(h,'Spun shade',(0,0,0),metal(h),[(.023,.457),(.029,.484),(.046,.487),(.066,.466),
          (.102,.394),(.15,.295),(.185,.222),(.23,.144),(.285,.087),(.334,.068),(.364,.066)])
    h['cylinder']('Pendant diffuser', (0,0,.023),.45,.038,'FFF2DB')
    h['cylinder']('Neck', (0,0,.378),.044,.054,INK)
    h['cylinder']('Flex', (0,0,.721),.012,.656,'39383A')
    h['cylinder']('Ceiling rose', (0,0,1.065),.155,.036,metal(h))


KITCHEN_MODELS = {
    'kitchenLoftRange': cooker, 'kitchenLoftSink': sink, 'kitchenLoftPantry': pantry,
    'kitchenLoftIsland': island, 'kitchenBarStoolLoft': stool, 'kitchenLoftUtensils': utensils,
    'kitchenLoftJar': jar, 'lampPendantLoft': pendant,
}
