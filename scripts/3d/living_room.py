"""Soft furnishings, turned oak and small fittings for the living room."""
import math
import bpy
from mathutils import Vector

from interior_details import SOFAS, SHELVES, TABLES, veneer, project

WALL_SHELVES = {'livingShelvingA', 'livingShelvingB'}
TALL_PLANTS = {'plantTallGreen', 'plantTallPink', 'plantTallBlue', 'plantTallPurple'}
LIVING_IDS = (set(SOFAS) | set(TABLES) | SHELVES | WALL_SHELVES | TALL_PLANTS |
              {'livingFireplaceCream', 'livingBook', 'booksPile', 'japaneseCup', 'livingSpeaker', 'livingAirCon',
               'chairRockingOak', 'sofaPillow', 'carpetSmall', 'officeClockAni'} |
              {'chairClassic' + variant for variant in 'ABCD'})


def turned(h, name, foot, head, r1, r2, shade):
    """Taper a post between its two joints, including splayed legs."""
    a, b = Vector(foot), Vector(head)
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=r1, radius2=r2,
                                    depth=(b-a).length, location=(a+b)*.5)
    obj = h['finish'](bpy.context.object, name, shade)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return obj


def loft(h, name, loc, shade, rings, segments, shape):
    """A closed, smooth mesh from a stack of optionally scalloped contours."""
    vertices, faces = [], []
    for row, ring in enumerate(rings):
        for j in range(segments):
            vertices.append(shape(math.tau*j/segments, *ring))
            if row:
                a = (row-1)*segments + j
                b = (row-1)*segments + (j+1) % segments
                faces.append((a, b, b+segments, a+segments))
    faces.extend((tuple(reversed(range(segments))), tuple(range(len(vertices)-segments, len(vertices)))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    for face in mesh.polygons:
        face.use_smooth = True
    return h['finish'](obj, name, shade)


def scatter(h, pos, size, shade, tilt, turn=0):
    # A pinched seam and pulled-out corners distinguish the soft square throws
    # from the deep, load-bearing cushions that support the cat.
    def shape(a, z, k):
        def edge(v):
            return math.copysign(abs(v)**.36, v)
        x, y = edge(math.cos(a)), edge(math.sin(a))
        return (size*.5*k*x*(.94+.08*y*y), -size*.24*z, size*.5*k*y*(.92+.10*x*x))
    obj = loft(h, 'Linen throw', pos, shade, [(-1,.11),(-.86,.52),(-.56,.84),(-.17,.98),
               (0,1.03),(.17,.98),(.56,.84),(.86,.52),(1,.11)], 32, shape)
    obj.rotation_euler = (-.19, tilt, turn)
    return obj


def rosette(h, pos, radius, shade, upright=False):
    # Eight radial gathers converge at a recessed fabric button.
    def shape(a, z, k):
        gather = math.cos(8*a)
        r = radius*k*(.972+.028*gather)
        depth = radius*.47*(z + .065*gather*math.sin(math.pi*k))
        return (r*math.cos(a), -depth, r*math.sin(a)) if upright else (r*math.cos(a), .86*r*math.sin(a), depth)
    obj = loft(h, 'Tufted rose', pos, shade, [(-1,.48),(-.90,.78),(-.64,.94),(-.32,1),
               (.31,1),(.64,.94),(.89,.76),(1,.56),(.93,.34),(.68,.16),(.60,.065)], 48, shape)
    button = h['sphere']('Fabric button', (0,-radius*.30,0) if upright else (0,0,radius*.30),
                         (radius*.118,)*3, shade, obj)
    if upright:
        obj.rotation_euler.x = -.14
        button.scale.y *= .55
    else:
        button.scale.z *= .55


def table(h, model):
    box, cylinder = h['box'], h['cylinder']
    brass = h['material']('Honey brass', 'D5A057', .35, .38)
    if model == 'livingSmallTable':
        # The coffee table sits just below sofa seat height at its shop scale.
        cylinder('Round oak tabletop', (0,0,.987), .855, .144, 'wood')
        h['torus']('Rounded bead', (0,0,.932), .787, .018, 'E5AD6D')
        # A cat can still pass between each pair when the table is enlarged.
        for x in (-1,1):
            for y in (-1,1):
                turned(h, 'Tapered oak leg', (x*.501,y*.501,.012), (x*.393,y*.393,.949),
                       .057,.087,'C88B4F')
        return
    coffee = model == 'livingTable'
    box('Rounded tabletop', (0,0,1), (1.70,1.15,.13), 'wood', .06)
    # Keep the landing plane and saved footprints. Each base has its own
    # silhouette, independent of the finish chosen by the player.
    if model == 'tablePink':
        for x in (-.43,.43):
            cylinder('Drum pedestal', (x,0,.49), .298, .89, TABLES[model])
            for i in range(20):
                a = math.tau*i/20
                cylinder('Rounded flute', (x+.285*math.cos(a),.285*math.sin(a),.49),
                         .043,.875,TABLES[model])
            cylinder('Brass plinth', (x,0,.039), .307,.078,brass)
        return
    if model == 'tableBlue':
        for y in (-.38,.38):
            for side in (-1,1):
                brace = box('Trestle', (0,y+.056*side,.49), (.155,.106,1.44), TABLES[model],.043)
                brace.rotation_euler.y = side*.933
            for x in (-.59,.59):
                box('Oak foot',(x,y,.042),(.247,.21,.084),'B5794D',.027)
            cylinder('Brass pivot', (0,y,.49), .082,.254,brass,rotation=(math.pi/2,0,0))
        box('Lower stretcher',(0,0,.49),(.142,.81,.132),'B5794D',.035)
        return
    if model == 'tablePurple':
        box('Lower shelf',(0,0,.284),(1.63,1.09,.115),TABLES[model],.053)
        for x in (-.746,.11,.746):
            box('Cabinet side',(x,0,.632),(.112,1.047,.62),TABLES[model],.04)
        for x in (-.638,.638):
            for y in (-.385,.385):
                turned(h, 'Brass foot',(x*1.08,y*1.08,0),(x,y,.25),.046,.075,brass)
        for i, shade in enumerate(('628582','F5D49F','C17864')):
            box('Art book',(-.327+i*.022,-.147,.389+.097*i),(.516,.62,.094),shade,.016)
            box('Book title',(-.327+i*.022,-.46,.389+.097*i),(.22,.012,.026),'cream',.005)
        return
    box('Recessed apron', (0,0,.895), (1.46,.86,.10), '996340', .04)
    for x in (-.58,.58):
        for y in (-.31,.31):
            foot = (x*1.08,y*1.1,.012) if coffee else (x,y,0)
            turned(h,'Tapered oak leg',foot,(x,y,.878),.053,.067,'B5794D')
            cylinder('Brass ferrule', (foot[0],foot[1],.049), .051,.08,brass)
    if coffee:
        for y in (-.306,.306):
            box('Lower rail', (-.493,y,.212), (.417,.091,.08), 'BC8051', .025)
            turned(h,'Magazine rail',(-.339,y,.235),(-.339,y,.855),.017,.017,brass)
        for i in range(6):
            box('Oak magazine rack', (-.496,(i-2.5)*.117,.273), (.416,.091,.053), 'DCA16C', .02)
    else:
        box('Pencil drawer', (0,-.394,.835), (.93,.13,.15), TABLES[model], .038)
        box('Brass lip pull', (0,-.47,.847), (.24,.055,.038), brass, .015)


def foliage(h, x, z, trailing):
    """Miniature pothos as part of the shelf, clear of the centre landing."""
    shade = 'B5744F' if trailing else 'FAE3BC'
    turned(h,'Stoneware pot',(x,-.026,z),(x,-.026,z+.158),.105,.135,shade)
    h['torus']('Glazed lip',(x,-.026,z+.155),.131,.013,shade)
    h['cylinder']('Potting mix',(x,-.026,z+.16),.122,.013,'593A28')
    for i in range(8):
        a = i*2.4
        leaf = h['sphere']('Pothos leaf',(x+.097*math.cos(a),-.026+.097*math.sin(a),z+.22+i*.009),
                           (.117,.048,.025), ('729942','477843','94AD4A')[i%3])
        leaf.rotation_euler = (0,-.23-i*.058,a)
    if trailing:
        for side in (-1,1):
            points = [(x,-.03,z+.22),(x+.04*side,-.18,z+.19),(x+.07*side,-.24,z+.065)]
            for i in range(5 if side == 1 else 3):
                pt = (x+side*(.09+.025*math.sin(i*1.6)),-.25,z-.085*i-.018)
                points.append(pt)
                leaf = h['sphere']('Trailing leaf',pt,(.05,.021,.081),('769D39','4B783E')[i%2])
                leaf.rotation_euler.y = (-1)**i*.61
            h['curve']('Trailing vine',points,.008,'5E8039')


def wall_shelf(h, model):
    box = h['box']
    board = box('Wall shelf',(0,0,.25),(2,.42,.14),veneer('E5B077'),.048)
    project(board)
    for x in (-.65,.65):
        box('Oak corbel',(x,.16,.15),(.082,.12,.34),'C58A56',.028)
    if model == 'livingShelvingA':
        foliage(h,-.802,.32,True)
        box('Mini picture frame',(-.50,.071,.546),(.325,.055,.45),'A96039',.022)
        box('Art paper',(-.50,.039,.546),(.275,.015,.394),'FFF4DC',.006)
        h['sphere']('Vermilion sun',(-.546,.023,.626),(.07,.012,.075),'E98844')
        box('Indigo horizon',(-.46,.020,.49),(.15,.024,.122),'245259',.028)
        for i,col in enumerate(('588C92','E2AA4F','D57465','AC83A0','F2D79D','7B9C77','CD705B')):
            x = .323+i*.094
            height = (.27,.32,.346,.32,.37,.391,.36)[i]
            box('Clothbound volume',(x,.018,.32+height/2),(.088,.281,height),col,.013)
            box('Gilt title',(x,-.124,.32+height*.73),(.059,.009,.023),'FFF0C8',0)
    else:
        foliage(h,.78,.32,False)
        for i,col in enumerate(('65899F','F5C081','DF826E')):
            book = box('Stacked journal',(-.65,.009,.363+i*.086),(.46,.29,.085),col,.015)
            book.rotation_euler.z = (.08,-.09,.035)[i]
            box('Ivory pages',(0,-.144,0),(.42,.009,.046),'FFEDD2',0,book)
        h['sphere']('Pear vase',(.455,0,.451),(.127,.127,.144),'81B6AC')
        h['cylinder']('Vase neck',(.455,0,.602),.057,.123,'81B6AC')
        h['torus']('Vase rim',(.455,0,.659),.052,.014,'F7DC9D')


def shelf_frame(h, model, color):
    # The four usable horizontal boards retain their heights and depths.
    box = h['box']
    if model == 'shelfWood':
        for x in (-.68,.68):
            for side in (-1,1):
                turned(h, 'Ladder upright', (x,side*.305,.005), (x,side*.174,2.053), .056,.050,'CC9057')
                for z in (.12,.72,1.32):
                    h['sphere']('Dowel cap',(x,side*(.353-z*.064),z),(.034,.012,.034),'EBBD78')
        for z in (.34,.927,1.54):
            box('Book stop',(0,.248,z),(1.36,.055,.115),'DBA46A',.025)
    elif model == 'shelfBlue':
        # Open hoop ends, a pair of low drawers and crescent pulls.
        for x in (-.68,.68):
            points = [(x,-.282,.032), (x,-.282,1.72)]
            points += [(x,-.282*math.cos(a),1.72+.273*math.sin(a))
                       for a in (i*math.pi/8 for i in range(1,9))]
            h['curve']('Hoop upright', [*points,(x,.282,.032)], .052, color)
            for y in (-.282,.282):
                h['cylinder']('Brass glide',(x,y,.041),.062,.082,'gold')
        for x in (-.31,.31):
            box('Low drawer',(x,0,.418),(.594,.627,.485),color,.04)
            box('Pull',(x,-.327,.51),(.218,.058,.068),'gold',.025)
    else:
        for x in (-.68,.68):
            box('Shelf side',(x,0,1.05),(.12,.65,2.1),color,.05)
        box('Painted back',(0,.31,1.05),(1.45,.06,2.1),'E4EFE1' if model=='shelfGreen' else 'DDEBF0',.024)
        for i in range(9):
            box('Reeded timber',(i*.14-.56,.267,.445),(.083,.043,.481),color,.018)
    for z in (.12,.72,1.32,2.03):
        box('Shelf',(0,0,z),(1.46,.70,.11),'wood',.049)


def cloud_rug(h):
    def cloud(a,z,k):
        r = k*(.913+.052*math.cos(9*a)+.027*math.sin(5*a)+.018*math.cos(3*a))
        return (.915*r*math.cos(a),.643*r*math.sin(a),z)
    loft(h,'Rug',(0,0,0),'cream',[(.013,.94),(.019,.984),(.035,1),(.057,.995),
         (.072,.975),(.076,.94),(.076,.79),(.076,.45)],108,cloud)


def speaker(h):
    box, cylinder = h['box'], h['cylinder']
    shell = box('Speaker',(0,0,.69),(.59,.45,1.30),veneer('DDA46F'),.082)
    project(shell)
    box('Cloth grille',(0,-.22,.69),(.51,.037,1.19),'584138',.018)
    for z,r in ((.465,.185),(.946,.111)):
        h['torus']('Copper surround',(0,-.25,z),r,.017,'DE9E58',rotation=(math.pi/2,0,0))
        cylinder('Speaker cone',(0,-.242,z),r,.032,'413936',rotation=(math.pi/2,0,0))
        h['sphere']('Dome',(0,-.256,z),(r*.44,.027,r*.44),'A87048')
    for x in (-.098,0,.098):
        cylinder('Volume dial',(x,-.252,1.171),.033,.036,'E3B572',rotation=(math.pi/2,0,0))


def planter(h, model):
    # The soil plane stays at .45, shared with the animated leaf contacts.
    colors = {'plantTallGreen':'BF7453', 'plantTallPink':'EBADA3',
              'plantTallBlue':'74A5BB', 'plantTallPurple':'AE93B6'}
    glaze = colors[model]
    turned(h,'Ceramic planter',(0,0,.172),(0,0,.45),.254,.32,glaze)
    h['torus']('Pot rim',(0,0,.441),.304,.026,glaze)
    wood = '975938' if model=='plantTallGreen' else 'B68155'
    for i in range(4):
        a = i*math.pi/2
        turned(h, 'Plant stand', (.323*math.cos(a),.323*math.sin(a),.021),
               (.307*math.cos(a),.307*math.sin(a),.337),.026,.03,wood)
        h['box']('Cross support',(.15*math.cos(a),.15*math.sin(a),.154),
                 (.33,.042,.044),wood,.015).rotation_euler.z = a


def clock(h):
    axis = (math.pi/2,0,0)
    gold = h['material']('Honey brass','D7A353',.34,.4)
    h['cylinder']('Clock body',(0,0,.60),.54,.10,'CA8D4C',rotation=axis)
    h['cylinder']('Clock face',(0,-.063,.60),.48,.02,'FFEFCE',rotation=axis)
    h['torus']('Brass bezel',(0,-.059,.60),.48,.035,gold,rotation=axis)
    for i in range(12):
        a = i*math.pi/6
        h['box']('Oak hour index',(.399*math.sin(a),-.076,.60+.399*math.cos(a)),
                 (.028,.01,.095 if i%3==0 else .058),'93522E',.004).rotation_euler.y = a
    h['sphere']('Pivot cap',(0,-.099,.60),(.044,.018,.044),gold)


def air_conditioner(h):
    box = h['box']
    box('Air conditioner',(0,0,.40),(1.65,.37,.72),'FAF0DA',.134)
    box('Inlet',(0,-.173,.254),(1.38,.054,.157),'837368',.025)
    for z in (.211,.263,.315):
        box('Vent',(0,-.195,z),(1.33,.034,.021),'E1D2BB',.01)
    box('Maple fascia',(0,-.175,.555),(1.49,.051,.288),veneer('E5BF8E'),.021)
    h['sphere']('Indicator',(.61,-.204,.54),(.04,.009,.022),'41988F')


def teacup(h):
    celadon = h['material']('Celadon glaze','A3B958',.27)
    h['cylinder']('Saucer',(0,0,.077),.317,.052,celadon)
    h['torus']('Saucer lip',(0,0,.104),.293,.026,celadon)
    h['cylinder']('Foot ring',(0,0,.128),.121,.064,celadon)
    loft(h,'Cup',(0,0,0),celadon,[(.142,.112),(.173,.169),(.23,.209),(.30,.223),
         (.401,.232),(.426,.226),(.426,.201),(.389,.2)],32,
         lambda a,z,r:(r*math.cos(a),r*math.sin(a),z))
    h['cylinder']('Tea',(0,0,.383),.199,.015,'87482E')
    h['torus']('Handle',(.257,0,.302),.093,.026,celadon,rotation=(math.pi/2,0,0))
