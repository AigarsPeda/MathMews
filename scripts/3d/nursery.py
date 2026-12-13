"""Warm maple, woven baskets and soft toys for the teddy bear nursery."""
import math

import bpy
import numpy as np

from interior_details import project, weave
from living_room import loft, scatter, turned
from modern_living import fabric, pad
from room_finishes import rgb, texture_material

CREAM = 'F4E6CB'
OAK = 'D99B60'
HONEY = 'EFC080'
COCOA = '543629'
MILK = 'FFF4DE'
BUTTER = 'FFDA62'


def plush(h, name, center, radii, color):
    # Small features repeat on the shelf, prints, cot and toy box.
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, location=center)
    obj = bpy.context.object
    obj.scale = radii
    for face in obj.data.polygons:
        face.use_smooth = True
    h['finish'](obj, name, color)


def teddy(h, base, size, fur, portrait=False):
    x, y, z = base

    def piece(name, u, v, w, a, b, c, color=fur):
        depth = size * (.19 if portrait else 1)
        plush(h, name, (x + u*size, y + v*depth, z + w*size), (a*size,b*depth,c*size), color)

    piece('Bear belly', 0,0,.32, .257,.216,.32)
    piece('Bear head', 0,-.028,.681, .319,.262,.30)
    for s in (-1, 1):
        if not portrait:
            piece('Paw', .268*s,-.052,.334, .096,.119,.153)
            piece('Foot', .18*s,-.16,.135, .137,.155,.132)
        piece('Ear', .234*s,-.01,.898, .108,.083,.111)
        piece('Inner ear', .234*s,-.078,.898, .066,.026,.067, 'EDB58F')
        piece('Eye', .115*s,-.27,.702, .028,.027,.037, COCOA)
    piece('Muzzle', 0,-.26,.605, .142,.072,.113, MILK)
    piece('Nose', 0,-.33,.65, .054,.027,.036, COCOA)


def blanket(h):
    # Cross-sections wrap over the rail, with a wavy hem on the outside.
    cloth = fabric('butter', BUTTER, 12)
    path = [(-.449,.814),(-.465,1.159),(-.49,1.213),(-.544,1.235),
            (-.603,1.221),(-.627,1.177),(-.641,.945),(-.65,.626)]
    def section(a, i):
        y, z = path[i]
        t = math.copysign(abs(math.cos(a))**.45, math.cos(a))
        side = math.copysign(abs(math.sin(a))**.48, math.sin(a))
        dy = path[min(i+1,7)][0] - path[max(i-1,0)][0]
        dz = path[min(i+1,7)][1] - path[max(i-1,0)][1]
        r = (side*.022+.013*math.cos(10*t))/math.hypot(dy,dz)
        return .39+t*.343, y + r*dz, z - r*dy + (.024*math.sin(5*t) if i == 7 else 0)
    throw = loft(h, 'Draped quilt', (0,0,0), cloth, [(i,) for i in range(len(path))], 64, section)
    throw['sweep_ring_size'] = 64
    project(throw, (0,2))


def crib(h):
    from room_pack_furniture import star
    box = h['box']
    for s in (-1,1):
        for t in (-1,1):
            x, y = s*.992, t*.534
            turned(h, 'Tapered foot', (x,y,0), (x,y,.235), .045,.062, OAK)
            box('Corner post', (x,y,.69), (.099,.099,1.006), CREAM, .019)
        for z, height in ((.285,.16),(1.146,.10)):
            box('Long rail', (0,s*.534,z), (1.985,.087,height), CREAM, .014)
            box('End rail', (s*.992,0,z), (.089,1.07,height), CREAM, .014)
        for i in range(-7,8):
            box('Cot slat', (i*.124,s*.534,.726), (.046,.04,.77), CREAM, .01)
        for i in range(-3,4):
            box('End slat', (s*.992,i*.134,.726), (.04,.052,.77), CREAM, .01)
    box('Base', (0,0,.295), (1.92,1.03,.095), CREAM)
    pad(h,'Mattress', (0,0,.447), (1.92,.995,.233), fabric('oat',MILK), .16)
    pad(h,'Little pillow', (.332,.103,.613), (.565,.394,.122), BUTTER, .36)
    teddy(h, (-.693,.192,.561), .536, 'D9A36A')
    blanket(h)
    h['curve']('Mobile stand', [(0,.534,1.16),(0,.534,1.901)], .024, OAK)
    h['curve']('Mobile arm', [(0,.534,1.9),(0,-.042,1.9)], .024, OAK)
    h['sphere']('Finial', (0,.534,1.9), (.052,)*3, HONEY)
    h['torus']('Mobile hoop', (0,0,1.592), .247,.013,HONEY)
    for j in range(5):
        a = j*math.tau/5
        x,y = .247*math.sin(a),.247*math.cos(a)
        end = 1.39 if j%2 else 1.452
        h['curve']('Thread', [(0,0,1.897),(x,y,1.592)], .005, CREAM)
        h['curve']('Thread', [(x,y,1.592),(x,y,end)], .005, CREAM)
        star(h, (x,y,end), .084, (BUTTER,MILK,'EFA885',MILK,BUTTER)[j]).rotation_euler.z = a*.27


def wicker():
    v, u = np.mgrid[0:1:128j, 0:1:256j]
    picks = np.cos(math.tau*12*v)
    strands = np.sin(math.tau*20*u)
    raised = .18*strands**2 + .34*picks**2 + .24*picks*strands
    tone = .86+.28*raised+np.random.default_rng(42).normal(0,.026,u.shape)
    return texture_material('Willow braid', rgb('DCAB72')*tone[:,:,None], raised)


def changing_table(h):
    basket = wicker()
    for x in (-.653,.653):
        for y in (-.337,.337):
            h['box']('Leg', (x,y,.467), (.082,.083,.934), CREAM, .013)
    for z in (.19,.545,.906):
        h['box']('Maple board', (0,0,z), (1.39,.754,.074), CREAM, .012)
    for x in (-.308,.308):
        for z in (.36,.714):
            h['box']('Willow bin', (x,0,z), (.577,.623,.262), basket, .047)
            h['box']('Linen cuff', (x,0,z+.086), (.591,.632,.087), 'E4CCA7', .027)
            h['box']('Handle recess', (x,-.319,z+.087), (.162,.008,.038), '89674C', .004)
    mat = fabric('muslin','FBECD4')
    pad(h, 'Changing mat', (0,0,1.014), (1.34,.73,.147), mat, .18)
    for s in (-1,1):
        pad(h, 'Bolster', (0,s*.297,1.068), (1.324,.152,.172), mat)
    h['box']('Mat seam', (.02,0,1.088), (.009,.452,.003), 'D6BE9E')


def rocker(h):
    cloth = fabric('vanilla','FFF2D8')
    for x in (-.355,.355):
        rail = [(x,-.72,.16),(x,-.38,.065),(x,0,.04),(x,.43,.08),(x,.76,.19)]
        h['curve']('Curved rocking runner', rail, .045, OAK)
        for y in (-.26,.26):
            turned(h,'Rocker leg',(x,y,.063),(x*.95,y*.78,.41),.041,.056,OAK)
        arm = pad(h,'Padded arm',(x*1.35,-.044,.673),(1.01,.215,.61),cloth,.32,True)
        arm.rotation_euler.z = math.pi/2
        arm.rotation_euler.x = -.088
    pad(h,'Seat base',(0,0,.442),(1.11,1.02,.224),cloth)
    pad(h,'Nursery seat pad',(0,-.079,.594),(.835,.891,.192),cloth)
    back = pad(h,'High back',(0,.386,1.035),(1.037,.29,1.127),cloth,.38,True)
    back.rotation_euler.x = -.143
    v, u = np.mgrid[0:1:128j, 0:1:128j]
    check = ((u*10 % 1) < .5)*.15 + ((v*10 % 1) < .5)*.15
    yarn = weave('Gingham',rgb('ECC493')*(1-check[:,:,None]), np.random.default_rng(42))
    cushion = scatter(h, (.01,.182,.953), .553, yarn, .097)
    project(cushion, (0,2))


def shelf(h):
    box = h['box']
    box('Wall backplate', (0,.172,.51), (1.26,.042,1.02), 'B57946', .01)
    for z in (.031,.51,.99):
        box('Shelf board', (0,0,z), (1.26,.389,.064), OAK,.017)
    for x in (-.6,.6):
        box('Shelf end', (x,0,.51), (.066,.39,1.016), OAK,.015)
    colors = ['F4CC6F','F4E3C5','8BA77B','EF8262','899CA9','BFD482']
    for i, x in enumerate([-.507,-.418,-.329,-.208,-.008,.124,.214,.304,.394,.484]):
        height = [.315,.298,.36,.33][i%4]
        book = box('Story book', (x,-.025,.543+height/2), (.077,.274,height),colors[i%6],.009)
        book.rotation_euler.y = {3:-.2,4:.31}.get(i,0)
    for i in range(3):
        box('Picture book', (-.308,-.03,.101+i*.073), (.42,.3,.071),colors[4-i],.009)
    for x,z,size,fur in [(-.381,1.022,.398,'C88D55'),(0,1.022,.282,CREAM),
                         (.359,1.022,.452,'C5A487'),(.232,.064,.412,'B17244')]:
        teddy(h, (x,-.016,z), size, fur)


def rug(h):
    # One continuous spiral with alternating diagonals for the two plies.
    v, u = np.mgrid[-1:1:384j,-1:1:384j]
    r = np.hypot(u,v)
    angle = np.arctan2(v,u)
    coil = r*math.tau*19 + angle
    twist = angle*np.maximum(1,np.round(135*r))
    relief = .59*np.cos(coil) + .25*np.cos(twist+2.7*np.sin(coil))
    tone = .943+.148*relief+np.random.default_rng(23).normal(0,.046,r.shape)
    cloth = texture_material('Coiled jute',rgb('EED3A9')*tone[:,:,None], relief)
    obj = loft(h,'Jute rug',(0,0,0),cloth,[(.96,0),(.98,.01),(.982,.021),(.97,.033),(.96,.034)],
               80, lambda a,r,z: (r*math.cos(a),r*math.sin(a),z))
    project(obj,(0,1))
    # A contrasting cord hides the cut edge of the outer coil.
    h['torus']('Flax binding', (0,0,.019), .969, .014, 'CFA675')


def cloud(h):
    # A single continuous diffuser lets the wall switch illuminate all the lobes.
    h['box']('Wall backplate', (0,.0,.204), (.44,.078,.199), MILK)
    outline = [(-.27,.045),(.27,.045)]
    for x, z, radius, start, end in [(.27,.155,.11,-90,85.62),(.119,.242,.161,8.10,99.96),
                                     (-.054,.253,.207,45.47,164.32),(-.249,.177,.132,91.87,270)]:
        for i in range(1,13):
            a = math.radians(start+(end-start)*i/12)
            outline.append((x+radius*math.cos(a), z+radius*math.sin(a)))

    # Inset the face along the silhouette to keep the joins between lobes smooth.
    def profile(a, y, scale):
        x,z = outline[round(a*len(outline)/math.tau)]
        return x*scale, y, .225+(z-.225)*scale
    loft(h, 'Cloud diffuser', (0,0,0), 'FFE9B3',
         [(-.024,.94),(-.04,1),(-.099,1),(-.115,.982),(-.123,.95),(-.125,.91),(-.125,.86)],
         len(outline), profile)
    for s in (-1,1):
        plush(h,'Eye', (.104*s,-.128,.222), (.015,.009,.023), COCOA)
        plush(h,'Rosy cheek', (.166*s,-.128,.181), (.031,.008,.017),'FC9977')
    h['curve']('Smile', [(-.033,-.131,.183),(0,-.131,.168),(.033,-.131,.183)], .006, COCOA)


def toy_box(h):
    box = h['box']
    box('Bottom', (0,0,.039), (.84,.602,.075), CREAM)
    for sign in (-1,1):
        box('Side', (sign*.397,0,.221), (.048,.594,.441), CREAM, .013)
        box('Panel', (0,sign*.275,.221), (.799,.052,.441), CREAM, .014)
    h['curve']('Cotton loop',[(-.121,-.304,.329),(0,-.355,.203),(.121,-.304,.329)],.021,MILK)
    teddy(h, (-.174,.023,.228), .448, 'D7AB7C')
    h['sphere']('Duck body',(.172,-.058,.362),(.156,.152,.126),BUTTER)
    h['sphere']('Duck head',(.172,-.092,.5),(.122,.116,.13),BUTTER)
    plush(h,'Beak',(.172,-.207,.471),(.063,.052,.03),'EA9042')
    for s in (-1,1):
        plush(h,'Eye',(.172+s*.061,-.19,.526),(.016,)*3,COCOA)


def prints(h):
    for x, fur in [(-.577,'E3A34E'),(.577,'AF8667')]:
        h['box']('Frame', (x,0,.288), (.546,.055,.576), OAK, .013)
        h['box']('Mount', (x,-.03,.288), (.474,.015,.497), MILK, .005)
        teddy(h, (x,-.042,.051), .405, fur, True)


def hamper(h):
    braid = wicker()
    h['cylinder']('Wicker drum',(0,0,.305),.304,.61,braid)
    h['torus']('Upper binding',(0,0,.58),.304,.016,'B98050')
    h['cylinder']('Basket lid',(0,0,.638),.319,.088,braid)
    h['curve']('Loop', [(-.066,0,.68),(0,0,.73),(.066,0,.68)],.015,'BC864D')


NURSERY_MODELS = {
    'kidsCrib': crib, 'kidsChangingTable': changing_table, 'chairRockingNursery': rocker,
    'kidsTeddyShelf': shelf, 'rugJute': rug, 'lampCloud': cloud, 'kidsToyChest': toy_box,
    'kidsBearPoster': prints, 'kidsWickerBasket': hamper,
}
