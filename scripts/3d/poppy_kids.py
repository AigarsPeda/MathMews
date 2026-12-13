"""Poppy playroom. Dimensions and material slots shared by all three views."""
import math

from interior_details import project
from living_room import scatter, turned
from modern_living import fabric, pad


RED = 'EA483B'
WHITE = 'F5F5F3'
OAK = 'E1B78C'
INK = '303039'
PEBBLE = 'BFBAB6'
PAPER = 'FFF8EE'


def sofa(h):
    box = h['box']
    cloth = fabric('poppy', RED)
    box('Low upholstered rail', (0,0,.233), (2.79,1.14,.28), cloth, .069)
    box('Rear rail', (0,.516,.642), (2.77,.138,.872), cloth, .055)
    for side in (-1, 1):
        for y in (-.483, .458):
            x = side*1.259
            turned(h, 'Foot', (x,y,0), (x,y,.126), .041, .057, INK)
        # A low, tapered arm with a rising back corner.
        arm = box('Sloped arm', (side*1.302,0,.62), (.191,1.16,.894), cloth, .065)
        for v in arm.data.vertices:
            if v.co.z > 0:
                v.co.z += .216*v.co.y
        pad(h, 'Seat cushion', (side*.604,-.095,.531), (1.199,.978,.338), cloth, .18)
        back = pad(h, 'Back cushion', (side*.602,.351,1.004),
                   (1.196,.311,.754), cloth, .22, True)
        back.rotation_euler.x = -.127
        scatter(h, (side*.963,.109,.966), .55, RED, side*.17, -side*.44)
    scatter(h, (-.651,.019,.949), .491, WHITE, -.255, .18)


def coffee_table(h):
    box = h['box']
    rail = h['material']('Pearl enamel', 'E2DDD8', .28, .36)
    for x in (-.389, .389):
        for y in (-.424, .424):
            box('Square tube', (x,y,.213), (.027,.027,.426), rail, .006)
    box('Inset rim', (0,0,.422), (.832,.905,.036), rail, .01)
    box('Rounded tabletop', (0,0,.452), (.787,.862,.027), RED, .009)


def desk(h):
    box = h['box']
    for side in (-1, 1):
        box('Trestle', (side*1.18,0,.394), (.066,.776,.788), 'B49780', .012)
    box('Rear apron', (0,.362,.67), (2.314,.038,.226), 'B49780', .009)
    # A mobile file pedestal and an upholstered storage cube below the desk.
    x = .37
    box('Recessed foot', (x,.018,.036), (.436,.585,.072), PEBBLE, .012)
    box('Pedestal back', (x,.34,.362), (.494,.042,.641), WHITE, .008)
    for side in (-1, 1):
        box('Pedestal side', (x+.24*side,.026,.354), (.026,.604,.626), WHITE, .007)
    for z in (.057, .664):
        box('Pedestal end', (x,.008,z), (.51,.7,.034), WHITE, .008)
    for z in (.216, .503):
        box('Drawer front', (x,-.298,z), (.49,.045,.276), WHITE, .008)
        box('Recessed drawer pull', (x,-.325,z+.078), (.122,.013,.012), PEBBLE, .004)
    box('Storage cube', (.884,.009,.311), (.458,.681,.622), RED, .038)
    box('Box lid', (.884,.009,.643), (.461,.685,.055), RED, .012)
    box('Rounded tabletop', (0,0,.802), (2.526,.912,.056), OAK, .016)


def studio_display(h):
    box = h['box']
    box('Stand foot', (0,.098,.017), (.334,.242,.034), INK, .009)
    box('Neck', (0,.151,.149), (.091,.04,.27), INK, .009)
    box('Monitor', (0,.129,.406), (.902,.058,.52), WHITE, .019)
    box('Screen', (0,.099,.407), (.868,.009,.481), '1D2130', .004)
    # A moon and sparse stars on a dark blue desktop.
    h['cylinder']('Screen content', (.246,.092,.535), .052, .006, 'F8D8AD', rotation=(math.pi/2,0,0))
    for x, z in [(-.311,.41),(-.28,.573),(-.193,.54),(-.047,.376),(.099,.517),(.35,.326)]:
        h['cylinder']('Screen content', (x,.089,z), .009, .006, PAPER, rotation=(math.pi/2,0,0))
    box('Keyboard', (0,-.17,.017), (.654,.209,.034), WHITE, .016)
    for i in range(4):
        box('Key row', (0,-.237+.046*i,.036), (.603,.032,.011), 'DADDE0', .004)
    h['sphere']('Mouse', (.438,-.163,.031), (.06,.086,.036), WHITE)
    # Headphones rest on a separate hook to the left of the display.
    box('Headset foot', (-.707,.072,.016), (.237,.211,.032), '68636A', .012)
    turned(h, 'Headset rack', (-.707,.11,.015), (-.707,.11,.469), .016, .016, INK)
    turned(h, 'Hook', (-.707,.11,.465), (-.707,-.007,.465), .023, .023, INK)
    h['curve']('Headband', [(-.854,.043,.266),(-.816,.043,.446),(-.707,.043,.504),
                           (-.598,.043,.446),(-.56,.043,.266)], .021, INK)
    for side in (-1, 1):
        x = -.707+.147*side
        h['sphere']('Earpad', (x,.043,.253), (.055,.088,.1), INK)
        h['sphere']('Earcup', (x+.039*side,.043,.253), (.032,.081,.093), '86828A')


def book_row(h, x, z, colors, depth=.22):
    for i, color in enumerate(colors):
        height = .243+.025*((5*i+2)%4)
        h['box']('Volume', (x,0,z+height/2), (.077,depth,height), color, .006)
        h['box']('Spine label', (x,-depth/2,z+.065), (.055,.008,.024), 'DFDACC', .002)
        x += .082


def stack(h, x, z, count, width=.33):
    for i in range(count):
        color = [PEBBLE, 'E5CFBC', WHITE, '8D8886'][i%4]
        book = h['box']('Album', (x,0,z+i*.055+.027), (width,.214,.054), color, .005)
        book.rotation_euler.z = (-.11,.04,.16)[i%3]


def grid(h):
    box = h['box']
    box('Backing', (0,.258,.502), (1.19,.025,.97), 'D2D1CD', .006)
    for x in (-.584, 0, .584):
        box('Divider', (x,0,.502), (.036,.516,.946), WHITE, .007)
    for z in (.022, .501, .98):
        box('Rounded cabinet top' if z > .9 else 'Divider', (0,0,z), (1.207,.522,.044), WHITE, .008)
    stack(h,.288,.044,4,.37)
    book_row(h,-.48,.044,['79757B', PEBBLE, WHITE, 'E3C9B0', INK], .297)
    stack(h,-.28,.523,3,.361)
    box('Canvas bin', (.295,-.036,.699), (.482,.413,.352), RED, .024)
    box('Lid', (.295,-.036,.881), (.49,.417,.027), 'F7A18D', .008)
    box('Label', (.295,-.246,.743), (.132,.01,.054), PAPER, .004)


def library(h):
    box = h['box']
    for z in (.024, .517):
        box('Wall shelf', (0,0,z), (2.13,.37,.048), OAK, .01)
    book_row(h,-.969,.048,[PEBBLE, INK, 'E6DACE', WHITE, '5C5962', WHITE, 'C5BCB4'])
    book_row(h,-.958,.541,[INK, PEBBLE, 'F7EFE7', '595D64', WHITE])
    stack(h,.695,.541,3,.402)
    stack(h,.235,.048,2,.365)
    for x, z, r in [(-.172,.048,.118),(-.313,.541,.096)]:
        h['sphere']('Ceramic vase', (x,0,z+r), (r,r,r*1.05), WHITE)
        h['cylinder']('Neck', (x,0,z+2*r), r*.48, .069, WHITE)
    # A book lamp with a tilted shade.
    box('Reading light base', (.709,0,.064), (.247,.166,.032), WHITE, .011)
    turned(h, 'Arm', (.786,0,.074), (.786,0,.372), .013,.013, INK)
    turned(h, 'Elbow', (.786,0,.372), (.575,0,.383), .013,.013, INK)
    turned(h, 'Cone', (.492,0,.256), (.588,0,.397), .107,.063, WHITE)
    turned(h, 'Reflector', (.49,0,.253), (.494,0,.26), .083,.083, 'B4A598')


def ledges(h):
    for i, z in enumerate([.021,.39,.759,1.128]):
        h['box']('Wall shelf', (0,0,z), (.918,.367,.042), OAK if i < 2 else WHITE, .008)
        if i < 3:
            stack(h,-.163,z+.021,2+i%2,.409)
            stack(h,.238,z+.021,1+i%3,.29)


def print_frame(h, x, y, z, motif):
    box = h['box']
    box('Frame', (x,y,z), (.429,.045,.43), WHITE, .01)
    box('Paper', (x,y-.025,z), (.377,.009,.377), 'F9F4EF', .004)
    h['cylinder']('Ink disk', (x+.068,y-.032,z+.063), .052, .006,
                  RED if motif != 1 else 'D4AF89', rotation=(math.pi/2,0,0))
    for i in range(3):
        length = (.192,.137,.092)[i]
        mark = box('Ink stroke', (x-.026+i*.019,y-.037,z-.014-.036*i),
                   (length,.007,.021), INK if i != 2 else PEBBLE, .003)
        mark.rotation_euler.y = (.51,-.22,.21)[motif]


def gallery(h):
    for i, x in enumerate([-.833,0,.833]):
        print_frame(h,x,0,.215,i)


def accent(h):
    box = h['box']
    box('Painted wall panel', (0,.124,1.265), (1.37,.043,2.53), RED, .009)
    for z in (1.077, 1.655):
        box('Wall shelf', (0,0,z), (1.065,.298,.038), WHITE, .007)
    print_frame(h,.031,.079,2.167,1)
    stack(h,.198,1.096,4,.32)
    for x, z, height, radius in [(-.298,1.096,.211,.091),(-.237,1.674,.283,.113),(.23,1.674,.164,.119)]:
        h['cylinder']('Ceramic pot', (x,0,z+height/2), radius, height, WHITE)
        h['cylinder']('Cork lid', (x,0,z+height), radius*1.035, .031, PEBBLE)


def rug(h):
    box = h['box']
    box('Bound edge', (0,0,.012), (3.17,2.73,.024), 'DCD5CF', .011)
    pile = box('Pile', (0,0,.023), (3.143,2.701,.017), fabric('chalk','FBFAF9'), .008)
    square = box('Woven square', (.586,-.448,.032), (1.16,1.16,.005), fabric('poppy', RED), .002)
    for obj in (pile,square):
        project(obj,(0,1))


def sketchbook(h):
    box = h['box']
    box('Sketchbook cover', (.098,0,.013), (.349,.285,.026), INK, .008)
    for side in (-1,1):
        sheet = box('Pages', (.098+.084*side,0,.036), (.164,.267,.029), PAPER, .005)
        sheet.rotation_euler.y = -.057*side
    turned(h, 'Pencil', (.113,-.103,.064), (.219,.087,.064), .009,.009, RED)
    h['cylinder']('Cup', (-.174,.048,.094), .085, .188, WHITE)
    h['cylinder']('Cocoa', (-.174,.048,.189), .07, .006, '794D37')
    h['torus']('Handle', (-.26,.048,.1), .054, .014, WHITE, rotation=(math.pi/2,0,0))


POPPY_MODELS = {
    'sofaPoppy': sofa, 'tablePoppy': coffee_table, 'deskStudio': desk,
    'computerStudio': studio_display, 'shelfGrid': grid, 'kidsLibrary': library,
    'kidsLedges': ledges, 'kidsAccentPanel': accent, 'kidsGalleryPoster': gallery,
    'rugSquare': rug, 'kidsSketchbook': sketchbook,
}
