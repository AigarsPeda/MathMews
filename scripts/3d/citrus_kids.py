"""Tangerine study and sleep furniture, shared by room, store and plan."""
import math

from bedroom_additions import add_bed_quilt
from interior_details import project
from living_room import loft, scatter, turned
from modern_living import fabric, pad


CITRUS = 'FA792C'
WHITE = 'F5F3ED'
OAK = 'CC9365'
INK = '283640'


def bed(h):
    for side in (-1, 1):
        for y in (-1.005, .975):
            turned(h, 'Foot', (side*.84,y,0), (side*.82,y,.194), .021, .034, OAK)
    h['box']('Low platform', (0,0,.207), (1.916,2.32,.154), CITRUS, .041)
    pad(h, 'Padded headboard', (0,1.044,.627), (1.9,.186,1.03), WHITE, .21, True)
    pad(h, 'Mattress', (0,-.045,.398), (1.704,2.019,.256), WHITE, .19)
    for side in (-1, 1):
        pillow = scatter(h, (side*.427,.743,.7), .68, 'FFFEFC', .035*side)
        pillow.scale = (1.246,.92,.79)
        pillow.rotation_euler.x = -.72
        accent = scatter(h, (side*.394,.444,.759), .602, CITRUS, side*.061, -side*.054)
        accent.rotation_euler.x = -.51
    # The quilt lifts with the sleeping cat while the rounded skirt stays put.
    h['box']('Duvet skirt', (0,-.339,.444), (1.856,1.59,.305), 'FFFDF9', .075)
    add_bed_quilt(h, 'FFFDF9', stitched=False)


def desk(h):
    for x in (-.858, .858):
        for y in (-.257, .257):
            turned(h, 'Splayed leg', (x*1.075,y*1.28,0), (x,y,.768), .016, .038, OAK)
        h['box']('Apron', (x,0,.732), (.053,.581,.067), CITRUS, .012)
    h['box']('Pencil edge', (0,0,.763), (2.024,.762,.049), CITRUS, .014)
    h['box']('Rounded tabletop', (0,0,.799), (2.02,.76,.031), WHITE, .011)


def computer(h):
    # The keyboard, mouse and both displays move as one supported desktop item.
    box = h['box']
    for side in (-1, 1):
        x = side*.333
        box('Monitor foot', (x,.125,.014), (.244,.17,.028), INK, .01)
        box('Monitor arm', (x,.174,.127), (.062,.054,.23), INK, .016)
        box('Monitor', (x,.137,.329), (.658,.049,.401), INK, .019)
        box('Screen', (x,.11,.332), (.615,.012,.348), '39BCE0' if side == 1 else '2597BF', .005)
        # A continuous seascape across the two displays.
        box('Screen content', (x,.101,.207), (.614,.007,.092), '1886A9', .002)
        for i in range(3):
            box('Screen content', (x+.105-i*.073,.096,.187+i*.022),
                (.068+i*.034,.005,.009), '80DFF7', .002)
    h['cylinder']('Screen content', (.385,.099,.399), .055, .007, 'FFF2BB',
                  rotation=(math.pi/2,0,0))
    box('Keyboard', (0,-.141,.017), (.617,.189,.034), INK, .015)
    for row in range(4):
        box('Key row', (0,-.203+.041*row,.036), (.579,.027,.014), '627079', .006)
    h['sphere']('Mouse', (.424,-.138,.024), (.055,.076,.031), INK)
    box('Pencil cup', (-.552,-.125,.077), (.149,.132,.154), CITRUS, .016)
    for i, shade in enumerate([OAK, INK, 'E9BA54']):
        x = -.59+.033*i
        turned(h, 'Pencil', (x,-.12,.105), (x+.034*(i-1),-.12,.246-i*.019), .011, .011, shade)


def chair(h, swivel=False):
    if swivel:
        steel = h['material']('Caster steel', 'AEADA9', .34, .58)
        h['cylinder']('Spindle', (0,0,.237), .046, .324, steel)
        for i in range(5):
            a = math.tau*i/5
            x, y = .323*math.cos(a), .323*math.sin(a)
            turned(h, 'Spoke', (0,0,.142), (x,y,.08), .027, .019, steel)
            h['sphere']('Wheel', (x,y,.043), (.042,.042,.043), '504A46')
        pad(h, 'Seat', (0,0,.411), (.785,.734,.179), CITRUS, .96)
    else:
        for x in (-.203, .203):
            for y in (-.185, .185):
                turned(h, 'Beech leg', (x*1.26,y*1.32,0), (x,y,.443), .019, .032, OAK)
        pad(h, 'Seat', (0,0,.459), (.591,.566,.083), CITRUS, .58)

    # Curve the back toward the sitter along its two outside edges.
    def back(a, z, width, depth):
        x = math.cos(a)
        return x*width, depth*math.sin(a)-.085*x*x+.145*z, z
    obj = loft(h, 'Backrest', (0,.298 if swivel else .253,.431), CITRUS,
               [(0,.269,.046),(.098,.297,.068),(.326,.281,.067),
                (.479,.241,.052),(.525,.209,.04),(.557,.135,.022),(.567,.05,.009)], 32, back)
    if not swivel:
        obj.scale = (.93,.64,1.03)


def cabinet(h, count):
    # Drawer fronts are picked up by the shared slide-out tray rig.
    w, d, height = (.959,.68,1.148) if count == 3 else (.597,.581,.524)
    box = h['box']
    box('Recessed foot', (0,0,.038), (w-.092,d-.115,.076), 'C7B4A3', .018)
    box('Back', (0,d/2-.022,height/2), (w,.044,height-.018), WHITE, .009)
    for side in (-1, 1):
        box('Cheek', (side*(w-.036)/2,0,height/2+.028), (.036,d-.034,height-.094), WHITE, .009)
    box('Base', (0,0,.083), (w,d,.04), WHITE, .01)
    box('Rounded cabinet top', (0,0,height-.024), (w+.017,d+.034,.048), WHITE, .015)
    pitch = (height-.153)/count
    for i in range(count):
        z = .103+pitch*(i+.5)
        box('Drawer front', (0,-d/2,z), (w-.022,.049,pitch-.016), WHITE, .012)
        box('Recessed drawer pull', (0,-d/2-.024,z+pitch*.31), (.237,.016,.018), 'CAAC93', .007)


def succulent(h, x, y, z, pot):
    turned(h, 'Mini pot', (x,y,z), (x,y,z+.125), .061, .082, pot)
    h['cylinder']('Soil', (x,y,z+.124), .071, .009, '68503C')
    for i in range(7):
        a = i*2.39
        leaf = h['sphere']('Sprout', (x+.048*math.cos(a),y+.048*math.sin(a),z+.168+.009*i),
                           (.065,.025,.02), ('6B894C','96AB5B','466648')[i%3])
        leaf.rotation_euler = (0,-.51-.103*i,a)


def cubby(h):
    box = h['box']
    for x in (-.869, .869):
        box('Bookend', (x,0,.243), (.051,.455,.484), CITRUS, .009)
    box('Backing', (0,.21,.243), (1.699,.034,.46), 'CE602A', .006)
    for z in (.026, .46):
        box('Wall shelf', (0,0,z), (1.77,.455,.05), CITRUS, .009)
    for i, color in enumerate(['697881','EED5B3','C27757','E4AD60','4E625E','FFF3DC','645451',
                               '7295A2','F0BB79','F5DCC3','536E65','F1C166','BD6743']):
        x = -.773+.107*i + (.144 if i > 5 else 0)
        height = .25+.037*((5*i)%4)
        box('Book', (x,-.013,.051+height/2), (.099,.304,height), color, .006)
        box('Book band', (x,-.167,.092), (.087,.009,.016), WHITE, .002)
    succulent(h,.663,.009,.485,WHITE)
    succulent(h,.449,-.021,.485,'C5633B')


def shelf(h):
    box = h['box']
    box('Accent panel', (0,.115,.214), (.572,.039,.423), CITRUS, .01)
    for z in (.021,.406):
        box('Wall shelf', (0,0,z), (1.062,.279,.042), WHITE, .012)
    for i, color in enumerate(['A95435','F2BC78','E9DAB9']):
        box('Notebook', (-.233,0,.067+.051*i), (.285,.197,.047), color, .006).rotation_euler.z = .094*i
    box('Oak frame', (-.187,.036,.604), (.277,.043,.353), OAK, .012)
    box('Small print', (-.187,.012,.604), (.24,.016,.307), 'B4D3D7', .006)
    h['cylinder']('Setting sun', (-.187,-.002,.609), .073, .014, 'FFEDAE', rotation=(math.pi/2,0,0))
    succulent(h,.307,.003,.427,'DC8155')
    h['sphere']('Bud vase', (.263,0,.131), (.078,.078,.099), WHITE)
    h['cylinder']('Vase neck', (.263,0,.222), .035, .068, WHITE)


def poster(h):
    box = h['box']
    box('Frame', (0,0,.454), (1.79,.059,.908), OAK, .015)
    box('Mount', (0,-.03,.454), (1.745,.022,.864), 'FFF9EF', .005)
    box('Sunset', (0,-.044,.454), (1.599,.011,.724), CITRUS, .005)
    h['cylinder']('Sun', (.326,-.053,.577), .137, .008, 'FFE6B7', rotation=(math.pi/2,0,0))
    for ridge in [[(-.77,.25),(-.39,.57),(-.1,.42),(.105,.615),(.336,.398),(.53,.49),(.77,.277)],
                  [(-.77,.38),(-.49,.304),(-.298,.408),(.038,.212),(.318,.326),(.77,.191)]]:
        for (x,z), (xx,zz) in zip(ridge, ridge[1:]):
            turned(h, 'Ridgeline', (x,-.061,z), (xx,-.061,zz), .01, .01, 'FFF1D6')


def lamp(h):
    h['box']('Lamp base', (0,0,.027), (.224,.213,.054), WHITE, .021)
    h['cylinder']('Stem', (0,0,.281), .014, .502, 'B29776')
    h['box']('Shade', (0,0,.582), (.302,.302,.288), CITRUS, .022)
    h['box']('Cube diffuser', (0,0,.437), (.273,.273,.018), 'FFF0C9', .008)


def rug(h):
    # Superellipse with a softly scalloped play-area edge.
    def outline(a, k, z):
        x, y = math.cos(a), math.sin(a)
        r = k*(.968+.032*math.cos(14*a))/(x**8+y**8)**.125
        return 2.01*r*x, 1.21*r*y, z
    loft(h, 'Bound edge', (0,0,0), 'EAD6BF',
         [(.989,0),(1,.008),(1,.021),(.989,.029)], 160, outline)
    cloud = loft(h, 'Pile', (0,0,0), fabric('cloud','FBFAF7'),
                 [(.975,.022),(.981,.027),(.976,.035),(.956,.038)], 160, outline)
    project(cloud, (0,1))


CITRUS_MODELS = {
    'bedroomBedCitrus': bed, 'deskCitrus': desk, 'computerDual': computer,
    'chairShell': chair, 'chairSwivel': lambda h: chair(h, True),
    'bedroomCitrusDresser': lambda h: cabinet(h, 3), 'bedroomCitrusStand': lambda h: cabinet(h, 1),
    'kidsBookCubby': cubby, 'kidsDisplayShelf': shelf, 'kidsSunsetPoster': poster,
    'lampTableCube': lamp, 'rugCloud': rug,
}
