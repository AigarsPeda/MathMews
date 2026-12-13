"""Bedroom furniture and a quilt whose named parent lifts around a sleeping cat."""
import math
import bpy
from living_room import scatter, turned
from interior_details import veneer, project

BEDROOM_IDS = {'bedroomBedRose', 'bedroomBedLilac', 'bedroomVanity', 'bedroomBench',
               'bedroomQuiltChest', 'bedroomSlippers', 'bedroomRug', 'bedroomDoubleBed',
               'bedroomWardrobe', 'bedroomNightstand', 'bedroomDresser', 'japaneseSeat'}


def add_bed_quilt(h, color='sage', folded=False, stitched=True):
    # Keep the edge flat while raising the middle. The same parent deforms the
    # stitched grid, so the quilt and its seams never separate during snuggling.
    h['box']('Quilt padded hem', (0, -.34, .53), (1.69, 1.43, .10), color, .04)
    pivot = h['empty']('Bed cover lift', (0, 0, .58))
    pivot.scale.z = .15
    def point(x, y):
        rise = .48 * max(0, 1 - (x / .85)**2)**1.4 * max(0, 1 - ((y + .32) / .72)**2)**.7
        return (x, y, rise)
    nx, ny = 24, 24
    vertices = [point(-.84 + 1.68*i/nx, -1.04 + 1.40*j/ny) for j in range(ny+1) for i in range(nx+1)]
    faces = [(j*(nx+1)+i, j*(nx+1)+i+1, (j+1)*(nx+1)+i+1, (j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    mesh = bpy.data.meshes.new('Soft quilt cloth');mesh.from_pydata(vertices, [], faces);mesh.update()
    obj = bpy.data.objects.new('Soft quilt cloth', mesh);bpy.context.collection.objects.link(obj)
    h['finish'](obj, 'Soft quilt cloth', color, pivot)
    for face in mesh.polygons: face.use_smooth = True
    # Thickness stays in the mattress when flat and gives the hem a soft edge.
    solid = obj.modifiers.new('Quilt thickness', 'SOLIDIFY');solid.thickness=.035
    if folded:
        # The fold follows the same deforming cloth when the cat burrows.
        for x in (-.858, .858):
            h['box']('Duvet overhang', (x, -.35, .433), (.154, 1.49, .297), color, .073)
        h['box']('Duvet foot', (0, -1.034, .437), (1.84, .169, .291), color, .079)
        for x in (-.865, .865):
            h['box']('Turned cuff', (x, .189, .519), (.169, .399, .237), 'A6B7E5', .081)
        # Round the rolled edge all the way across the bed, including the corners.
        for y, r, shade in ((.167,.191,'A6B7E5'), (.015,.062,'BBC9F3')):
            h['curve']('Rolled cotton', [(x,y,point(x,y)[2]+.009) for x in
                      [-.866+1.732*i/32 for i in range(33)]], r, shade, pivot)
        return pivot
    if not stitched:
        return pivot
    for x in (-.56, -.28, 0, .28, .56):
        h['curve']('Quilt stitching', [(a,b,c+.008) for a,b,c in [point(x,-1.02+1.36*i/24) for i in range(25)]], .006, 'cream', pivot)
    for y in (-.86, -.58, -.30, -.02, .26):
        h['curve']('Quilt stitching', [(a,b,c+.008) for a,b,c in [point(-.82+1.64*i/24,y) for i in range(25)]], .006, 'cream', pivot)
    return pivot

def double_bed(h):
    box = h['box']
    for x in (-.735,.735):
        for y in (-.941,.941):
            turned(h, 'Ash foot', (x,y,0), (x*.96,y*.96,.215), .047, .076, 'B77945')
    box('Oak bed frame', (0,0,.246), (1.78,2.22,.215), 'ECDAC3', .089)
    box('Upholstered headboard', (0,1.005,.647), (1.863,.186,1.035), 'F7E5CC', .09)
    box('Mattress', (0,-.02,.383), (1.689,2.06,.245), 'F2D8B1', .10)
    for x, color, angle in ((-.398,'BC80BB',-.056),(.398,'7489CA',.072)):
        pillow = scatter(h, (x,.723,.748), .671, color, angle)
        pillow.scale = (1.16,1,.821)
        pillow.rotation_euler.x = -.35
    scatter(h, (0,.571,.699), .398, 'FFCD86', -.11)
    add_bed_quilt(h, '788FCC', folded=True)


def sage_storage(h, model):
    box, sphere = h['box'], h['sphere']
    wardrobe = model == 'bedroomWardrobe'
    bedside = model == 'bedroomNightstand'
    width, depth, height = (1.50,.75,1.94) if wardrobe else ((.79,.642,.445) if bedside else (1.48,.73,.97))
    sage, panel = veneer('A3B18D', .27), veneer('C7D0AD', .2)
    for x in (-1,1):
        for y in (-1,1):
            foot = (x*(width/2-.095), y*(depth/2-.091), 0)
            turned(h, 'Furniture foot', foot, (foot[0]*.91,foot[1]*.91,.197), .036,.056,'B57747')
    project(box('Cabinet carcass', (0,0,.16+height/2), (width,depth,height), sage, .033))
    project(box('Rounded cabinet top', (0,0,.19+height), (width+.06,depth+.05,.065), sage, .027))
    if wardrobe:
        for side in (-1,1):
            x = side*.365
            project(box('Cabinet door',(x,-.4,1.13),(.713,.062,1.881),sage,.023), (0,2))
            for z, size in ((.677,.845),(1.593,.871)):
                project(box('Inset oak panel',(x,-.433,z),(.596,.023,size),panel,.011), (0,2))
            sphere('Wardrobe door handle',(side*.075,-.48,1.135),(.048,.059,.048),'CA8C44')
        return
    # Drawer faces, knobs and the hollow interior are articulated by the native rig.
    count = 1 if bedside else 3
    for i in range(count):
        z = .16+height*(i+.5)/count
        project(box('Drawer face',(0,-depth/2-.019,z),(width-.095,.047,height/count-.061),panel,.019),(0,2))
        for x in ([0] if bedside else [-.4,.4]):
            sphere('Drawer knob',(x,-depth/2-.069,z),(.042,.046,.042),'B87C43')
    if bedside:
        top = height+.2225
        box('Gallery rail',(0,.306,top+.128),(.846,.065,.285),sage,.024)
        for x in (-.391,.391):
            box('Bedside wing',(x,.147,top+.094),(.065,.361,.215),sage,.032)
        for i,col in enumerate(('C67066','F3D28B','658AAA')):
            book = box('Bedside book',(.171,-.057,top+.027+i*.055),(.276,.341,.054),col,.011)
            book.rotation_euler.z = .08*i
        x,y = -.175,-.082
        h['cylinder']('Lamp foot',(x,y,top+.019),.107,.038,'BC8855')
        turned(h,'Brass spindle',(x,y,top+.037),(x,y,top+.235),.018,.011,'C98A40')
        turned(h,'Linen shade',(x,y,top+.198),(x,y,top+.378),.133,.06,'FFF0C3')
        h['torus']('Lamp welt',(x,y,top+.203),.128,.006,'CF9A58')
    else:
        # Reserve the original vase footprint and leave both ends usable.
        top = height + .2225
        x, y = .18, .10
        sphere('Small ceramic vase', (x,y,top+.105), (.119,.119,.108), 'FAE4C0')
        turned(h, 'Vase neck', (x,y,top+.167), (x,y,top+.222), .063,.05,'FAE4C0')
        for dx, rise in ((-.104,.382), (.014,.48), (.107,.41)):
            flower = (x+dx,y-.038,top+rise)
            h['curve']('Flower stem', [(x,y,top+.19), (x+dx*.42,y,top+.296), flower], .009,'718247')
            for i in range(5):
                a = i * math.tau / 5
                sphere('Daisy petal', (flower[0]+.038*math.sin(a),flower[1],flower[2]+.038*math.cos(a)),
                       (.031,.018,.032),'FFF8E6')
            sphere('Pollen', (flower[0],flower[1]-.016,flower[2]), (.024,.022,.024),'F2A442')


def reading_chair(h):
    """Wrap a padded, gently sloping back around a low, broad reading seat."""
    box = h['box']
    for x in (-.361,.361):
        for y in (-.28,.28):
            turned(h,'Oak foot',(x,y,0),(x*.927,y*.927,.231),.044,.067,'B97745')
    box('Seat base',(0,0,.269),(1.02,.923,.278),'EAD7BD',.122)
    box('Down cushion',(0,-.083,.444),(.94,.809,.242),'FFF3D9',.118)
    wrap_back(h, 'Barrel back', 'F8EBD6', .209)
    scatter(h,(.079,.165,.757),.477,'BAC577',.195,-.11)


def wrap_back(h, name, shade, base):
    # A continuous U-shaped sweep, with rounded ends and a higher centre.
    path = [(-.502,y) for y in (-.44,-.414,-.36,-.21,0)]
    path += [(-.502*math.cos(i*math.pi/28), .415*math.sin(i*math.pi/28)) for i in range(1,29)]
    path += [(.502,y) for y in (-.21,-.36,-.414,-.44)]
    verts, faces = [], []
    for i,(x,y) in enumerate(path):
        ax,ay = path[max(0,i-1)]
        bx,by = path[min(len(path)-1,i+1)]
        dx,dy = bx-ax,by-ay
        length = math.hypot(dx,dy)
        tip = min(i,len(path)-1-i)
        radius = .100 * (.54,.88,1)[min(2,tip)]
        cap = .065 if tip==0 else .015 if tip==1 else 0
        top = .926 + .25*math.sin(y*3) - cap
        low = base+cap
        for j in range(24):
            a = math.tau*j/24
            def signed(v):
                return math.copysign(abs(v)**.47,v)
            r = radius*signed(math.cos(a))
            verts.append((x+r*dy/length,y-r*dx/length,(top+low)/2+signed(math.sin(a))*(top-low)/2))
            if i:
                p,q = (i-1)*24+j,(i-1)*24+(j+1)%24
                faces.append((p,q,q+24,p+24))
    faces.extend((tuple(reversed(range(24))),tuple(range(len(verts)-24,len(verts)))))
    mesh = bpy.data.meshes.new('Barrel back')
    mesh.from_pydata(verts,[],[tuple(reversed(f)) for f in faces])
    mesh.update()
    obj = bpy.data.objects.new('Barrel back',mesh)
    bpy.context.collection.objects.link(obj)
    for face in mesh.polygons:
        face.use_smooth = True
    return h['finish'](obj,name,shade)


def build_bedroom_addition(id, h):
    box, sphere, cylinder = (h[k] for k in ('box','sphere','cylinder'))
    if id=='bedroomDoubleBed':
        double_bed(h)
    elif id in ('bedroomWardrobe','bedroomNightstand','bedroomDresser'):
        sage_storage(h,id)
    elif id=='japaneseSeat':
        reading_chair(h)
    elif id.startswith('bedroomBed') or id.startswith('bed-house'):
        from interior_details import BEDS
        color = BEDS[id]
        timber = id in ('bed-houseB', 'bed-houseD', 'bed-houseE')
        frame = 'CC935D' if timber else 'EAD6B8'
        upholstery = frame if timber else color
        for x in (-.72,.72):
            for y in (-.94,.94):cylinder('Oak bed leg',(x,y,.13),.07,.26,'wood')
        box('Oak bed frame',(0,0,.246),(1.78,2.22,.215),frame,.07)
        if id == 'bedroomBedLilac':
            for i in range(-2,3):
                height = 1.11 - .076 * abs(i)**1.5
                box('Upholstered headboard',(i*.362,1,.121+height/2),(.379,.195,height),upholstery,.096)
                h['sphere']('Tuft button',(i*.362,.898,height-.061),(.035,.015,.035),'cream')
        elif id == 'bed-houseA':
            box('Upholstered headboard',(0,1,.547),(1.84,.18,.852),upholstery,.09)
            for x in (-.442,.442):
                h['sphere']('Cloud bolster',(x,1,.92),(.461,.101,.311),upholstery)
                h['sphere']('Fabric button',(x,.90,.999),(.036,.015,.036),'cream')
        elif id == 'bed-houseB':
            for x in (-.848,.848):
                box('Oak upright',(x,1,.674),(.136,.166,1.108),frame,.048)
            for i in range(-4,5):
                cylinder('Turned spindle',(i*.17,1,.759),.039,.819,frame)
            box('Oak cap rail',(0,1,1.163),(1.84,.174,.136),'B57E47',.051)
        elif id == 'bed-houseC':
            for x in (-.443,.443):
                box('Upholstered headboard',(x,1,.646),(.882,.18,1.049),upholstery,.09)
            for x in (-.858,.858):
                box('Padded wing',(x,.837,.79),(.123,.484,.881),upholstery,.06)
                box('Wing piping',(x,.593,.83),(.046,.018,.637),'cream',.009)
        else:
            box('Upholstered headboard',(0,1,.676),(1.84,.18,1.11),upholstery,.09)
        if id == 'bed-houseD':
            box('Daybed bolster',(-.858,0,.546),(.14,2.18,.79),frame,.068)
        if id in ('bed-houseE', 'bed-houseF'):
            # Leave the foot open for the cat to climb onto the lower quilt.
            for x in (-.845,.845):
                for y in (-1.048,1.048):
                    cylinder('Beech post',(x,y,1.137),.051,1.90,frame)
                box('Canopy rail',(x,0,2.04),(.09,2.12,.093),frame,.027)
            for y in (-1.048,1.048):
                box('Cross rail',(0,y,2.04),(1.70,.09,.093),frame,.027)
            if id == 'bed-houseE':
                box('Upper bunk',(0,0,1.603),(1.78,2.22,.125),frame,.049)
                box('Upper mattress',(0,0,1.75),(1.72,2.12,.18),'cream',.068)
                box('Upper duvet',(0,-.33,1.842),(1.72,1.45,.143),color,.068)
                box('Bed pillow',(0,.642,1.915),(.84,.51,.18),'cream',.079)
                for z in (.39,.74,1.09,1.44,1.79):
                    box('Ladder rung',(-.913,.735,z),(.068,.58,.059),frame,.022)
                for y in (.45,1.02):
                    cylinder('Ladder upright',(-.913,y,1.147),.035,1.85,frame)
            else:
                for x in (-.65,.65):
                    box('Gathered linen',(x,.864,1.452),(.43,.16,1.23),'FFF2D8',.078)
                    box('Curtain tie',(x,.858,1.25),(.44,.19,.09),'DEA452',.038)
        if id in ('bedroomBedRose','bed-houseD','bed-houseE','bed-houseF'):
            for x in (-.60,-.30,0,.30,.60):
                box('Headboard channel',(x,.89,.83),(.018,.018,.64),'B57E47' if timber else 'cream',.006)
        box('Mattress',(0,-.02,.383),(1.65,2.06,.245),'cream',.10)
        for x in (-.42,.42):
            pillow = box('Bed pillow',(x,.68,.707),(.788,.56,.27),'white',.08)
            pillow.rotation_euler.x = .594
        scatter(h, (0,.538,.681), .364, 'F8C372' if id.endswith('Rose') else 'F5ADBC', -.1)
        add_bed_quilt(h,color)
    elif id=='bedroomVanity':
        for x in (-.59,.59):
            for y in (-.22,.22):turned(h,'Vanity leg',(x,y,0),(x*.95,y*.91,.86),.033,.056,'C9925F')
        box('Vanity tabletop',(0,0,.88),(1.4,.64,.12),'paper',.04)
        box('Vanity drawer',(0,-.05,.73),(.78,.51,.18),'A5B898',.048)
        sphere('Drawer knob',(0,-.32,.73),(.035,.025,.035),'gold')
        box('Mirror frame',(0,.23,1.40),(.85,.10,.88),'DCAB79',.12)
        box('Vanity mirror',(0,.17,1.40),(.71,.018,.72),'CDDFDE',.10)
        cylinder('Perfume bottle',(.49,-.04,1.01),.065,.15,'pink')
        sphere('Perfume stopper',(.49,-.04,1.11),(.045,.045,.035),'gold')
    elif id=='bedroomBench':
        for x in (-.65,.65):
            for y in (-.20,.20):turned(h,'Bench leg',(x,y,0),(x*.93,y*.91,.44),.041,.071,'C18E5E')
        box('Bench oak base',(0,0,.42),(1.55,.62,.13),'wood',.04)
        box('Tufted bench cushion',(0,0,.54),(1.54,.65,.20),'93B7B6',.096)
        for x in (-.49,0,.49):sphere('Tuft button',(x,0,.642),(.023,.023,.009),'477D86')
    elif id=='bedroomQuiltChest':
        box('Linen chest',(0,0,.30),(1.12,.64,.58),'wood',.06)
        box('Chest lid',(0,0,.62),(1.17,.68,.10),'paper',.04)
        for x in (-.37,.37):box('Chest strap',(x,-.327,.31),(.055,.015,.48),'A76B43',.009)
        for x in (-.37,.37):sphere('Brass stud',(x,-.338,.454),(.033,.014,.033),'gold')
        for i,color in enumerate(('lilac','cream','pink')):box('Folded quilt',(0,0,.72+i*.09),(.77,.48,.095),color,.035)
    elif id=='bedroomSlippers':
        for x in (-.15,.15):
            sphere('Slipper sole',(x,0,.045),(.115,.26,.035),'A0AD64')
            sphere('Slipper toe',(x,-.09,.10),(.122,.144,.082),'C4CF87')
            sphere('Slipper lining',(x,.083,.073),(.094,.128,.018),'E9DAA2')
    elif id=='bedroomRug':
        box('Woven bedroom rug',(0,0,.025),(1.80,1.30,.035),'paper',.025)
        for i in range(18):
            for y in (-.68,.68):h['curve']('Cotton fringe',[(-.82+i*.096,y-.04,.025),(-.82+i*.096,y+.04,.025)],.012,'cream')
