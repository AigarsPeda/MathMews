"""Small-scale oak, brass and ceramic bathroom furnishings for the native room."""
import math

import bpy

from interior_details import project, veneer

FITTINGS = {
    'bathroomShowerBin', 'bathroomLaundryHamper', 'bathroomTowelStand',
    'bathroomBathWindow', 'bathroomWcFurniture', 'bathroomMirror',
    'bathroomHangingTowel', 'bathroomSmallShelf',
}
BATH_SUITE_IDS = FITTINGS | {
    'bathroomBathClawfootCream', 'bathroomBathCarpet', 'rugBraidedRound',
    'bathroomLightGlobe', 'bathroomWcAni',
}
FRONT = (math.pi / 2, 0, 0)
SIDE = (0, math.pi / 2, 0)


def surface(h, name, rows, color, closed=False):
    """Continuous smooth quads along a series of profiles or folds."""
    n = len(rows[0])
    faces = []
    for j in range(len(rows)-1):
        for i in range(n if closed else n-1):
            a, b = j*n+i, j*n+(i+1) % n
            faces.append((a, b, b+n, a+n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([p for row in rows for p in row], [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return h['finish'](obj, name, color)


def linen(h, name, center, width, height, color, gathered=False):
    x, y, z = center
    rows = []
    for j in range(13):
        t = j/12
        row = []
        for i in range(49):
            u = i/48 - .5
            w = (.09 + .91 * (1-t)**.65) if gathered else (1.07 - .07*t)
            phase = u * math.tau * 4 + .45 * math.sin(t*5+u*3)
            dip = (.36 * abs(u) if gathered else .01 * math.sin(phase)) * (1-t)
            row.append((x + width*w*u, y + .048 * math.cos(phase) * w,
                        z + height * (t - .5 + dip)))
        rows.append(row)
    cloth = surface(h, name, rows, color)
    cloth.modifiers.new('Hem thickness', 'SOLIDIFY').thickness = .012


def board(h, name, loc, size, wood, bevel=.04):
    obj = h['box'](name, loc, size, wood, bevel)
    project(obj)
    return obj


def toiletries(h, x, y, z, size, color):
    cylinder, sphere = h['cylinder'], h['sphere']
    cylinder('Bottle', (x, y, z+.12*size), .075*size, .23*size, color)
    sphere('Bottle shoulder', (x, y, z+.225*size), (.075*size, .075*size, .052*size), color)
    cylinder('Paper label', (x, y, z+.13*size), .077*size, .10*size, 'FFF4D9')
    cylinder('Bottle cap', (x, y, z+.285*size), .041*size, .065*size, 'DAA35A')


def bath_accessories(h, top, water, brass):
    """A freestanding shower at the head; leave the centre open for bathing."""
    box, sphere, cylinder, torus, curve = (h[k] for k in ('box', 'sphere', 'cylinder', 'torus', 'curve'))
    wood = veneer('D89957')
    board(h, 'Oak bath bridge', (-.72, 0, top+.033), (.37, 1.16, .066), wood)
    z = top + .066
    for side in (-1, 1):
        page = box('Open book', (-.74, .294+side*.096, z+.045), (.26, .19, .034), 'FFF3D7', .012)
        page.rotation_euler.x = side*.32
    cylinder('Mint tea cup', (-.70, -.07, z+.072), .078, .144, 'ABBF71')
    cylinder('Tea', (-.70, -.07, z+.144), .064, .005, '804E28')
    torus('Cup handle', (-.70, .015, z+.073), .046, .012, 'ABBF71', rotation=SIDE)
    for y, color in ((-.29, 'DE9084'), (-.45, 'ACB8D5')):
        cylinder('Votive', (-.74, y, z+.024), .061, .048, color)
        sphere('Candle wick', (-.74, y, z+.06), (.012, .012, .021), 'FFDC80')
    for a in (.28, 1.09, 2.45, 3.38, 4.01, 5.29):
        for i, size in enumerate((.105, .062, .08, .045)):
            angle = a + i*.12
            sphere('Bath foam', (.93*math.cos(angle), .37*math.sin(angle), water+.012),
                   (size, size, size*.64), 'FFFDF2')
    # Two upright supports keep the rail attached even away from a wall.
    rail = 2.47
    for x, y in ((-.80, .41), (1.12, 0)):
        cylinder('Rail socket', (x, y, top+.026), .046, .07, brass)
        cylinder('Brass upright', (x, y, (top+rail)/2), .016, rail-top, brass)
        sphere('Finial', (x, y, rail), (.043,)*3, brass)
    curve('Curved shower rail', [(-.8, .41, rail), (-.8, -.37, rail), (-.74, -.51, rail),
                                 (-.60, -.56, rail), (.95, -.56, rail), (1.12, -.46, rail),
                                 (1.12, 0, rail)], .021, brass)
    curve('Shower neck', [(1.12, 0, rail-.13), (.82, 0, rail-.13), (.69, 0, rail-.26)], .022, brass)
    cylinder('Rain head', (.69, 0, rail-.27), .135, .048, brass)
    cylinder('Rain rose', (.69, 0, rail-.294), .112, .012, 'FFF0C8')
    for i in range(5):
        torus('Curtain ring', (.454 + i*.125, -.56, rail-.032), .062, .011, brass, rotation=SIDE)
    linen(h, 'Pleated shower curtain', (.704, -.56, 1.515), .58, 1.77, 'F2DFC0')


def vanity(h, brass, porcelain):
    box, cylinder, torus, curve = (h[k] for k in ('box', 'cylinder', 'torus', 'curve'))
    oak = veneer('D18C4D')
    # The interaction rig hollows the carcass and hinges the pair of fronts.
    box('Vanity cabinet', (0, 0, .47), (1.30, .68, .84), oak, .055)
    board(h, 'Vanity top', (0, 0, .94), (1.40, .78, .115), oak)
    for side in (-1, 1):
        box('Cabinet door', (.316*side, -.355, .395), (.616, .058, .62), 'F6E2BC', .025)
        box('Cabinet handle', (.071*side, -.403, .57), (.026, .04, .15), brass, .012)
        board(h, 'Rounded oak cheek', (.645*side, 0, .49), (.09, .73, .90), oak)
    box('Basin apron', (0, -.355, .804), (1.25, .058, .167), 'F6E2BC', .024)
    box('Apron pull', (0, -.404, .804), (.30, .044, .032), brass, .015)
    # Turn a hollow ceramic bowl. The tap stream terminates over its drain.
    angles = [i * math.tau / 48 for i in range(48)]
    profile = [(.15, .99), (.235, 1.02), (.279, 1.10), (.29, 1.19),
               (.28, 1.205), (.255, 1.20), (.24, 1.105), (.19, 1.06), (.025, 1.048)]
    surface(h, 'Sink rim', [[(r*math.cos(a), -.064+r*math.sin(a), z) for a in angles]
                            for r, z in profile], porcelain, True)
    cylinder('Drain', (0, -.064, 1.047), .033, .012, brass)
    curve('Basin mixer', [(0, .27, .99), (0, .27, 1.32), (0, .17, 1.394),
                          (0, .025, 1.365), (0, -.015, 1.29)], .025, brass)
    for side in (-1, 1):
        cylinder('Tap control', (side*.132, .268, 1.046), .04, .10, brass)
    toiletries(h, -.46, .10, .995, 1.13, '88A281')
    cylinder('Toothbrush mug', (.472, .118, 1.098), .088, .202, '82A07A')
    for side in (-1, 1):
        x = .472+side*.039
        curve('Toothbrush', [(x, .12, 1.16), (x+side*.035, .12, 1.338)], .013, 'FFEBBB')
        box('Bristles', (x+side*.035, .12, 1.34), (.031, .046, .058), 'white', .012)
    torus('Hand towel ring', (.62, .295, 1.33), .074, .013, brass, rotation=FRONT)
    cylinder('Ring stand', (.62, .32, 1.157), .012, .324, brass)
    linen(h, 'Rose hand towel', (.62, .241, 1.18), .19, .36, 'D35870', True)


def washer(h, brass, porcelain):
    """The original bin now holds detergent on a compact front loader."""
    box, sphere, cylinder, torus = (h[k] for k in ('box', 'sphere', 'cylinder', 'torus'))
    box('Washer feet', (0, 0, .039), (.81, .675, .078), '534541', .035)
    box('Washer housing', (0, 0, .48), (.982, .809, .91), porcelain, .052)
    box('Control fascia', (0, -.402, .846), (.970, .043, .146), 'EDDCC8', .019)
    box('Soap drawer', (-.302, -.427, .846), (.262, .028, .102), porcelain, .013)
    for i, shade in enumerate(('CC9079', '9CAF79', 'B291AF')):
        cylinder('Program dial', (-.06+.18*i, -.44, .843), .044, .056, shade, rotation=FRONT)
    cylinder('Porthole surround', (0, -.419, .449), .299, .06, 'C0AF9B', rotation=FRONT)
    torus('Enamel door', (0, -.468, .449), .251, .044, porcelain, rotation=FRONT)
    glass = h['material']('Washer smoked glass', '304958', .22, .2)
    sphere('Drum glass', (0, -.454, .449), (.219, .04, .219), glass)
    arc = [(math.sin(a)*.165, -.491, .449+math.cos(a)*.165) for a in (-1.24, -.82, -.4, -.09)]
    h['curve']('Glass glint', arc, .009, '91B3BC')
    toiletries(h, -.234, .04, .935, 1.04, 'F6F0E2')
    cylinder('Detergent bin', (.018, .128, 1.055), .115, .24, 'F3E2C8')
    cylinder('Bamboo lid', (.018, .128, 1.18), .12, .036, brass)
    cylinder('Soap dish', (.215, -.11, .958), .121, .045, 'D7A45C')
    for i, shade in enumerate(('B1C9A6', 'E89988', 'BBACD4')):
        box('Soap', (.163+i*.053, -.11, .997), (.049, .106, .052), shade, .022)


def build_fitting(id, h):
    box, sphere, cylinder, torus, curve = (h[k] for k in ('box', 'sphere', 'cylinder', 'torus', 'curve'))
    brass = h['material']('Honey brass', 'E2A344', .27, .54)
    porcelain = h['material']('Ivory enamel', 'FFFAEE', .28)
    if id == 'bathroomWcFurniture':
        vanity(h, brass, porcelain)
    elif id == 'bathroomShowerBin':
        washer(h, brass, porcelain)
    elif id == 'bathroomBathWindow':
        oak = veneer('A96031')
        box('Window glass', (0, 0, .74), (1.98, .032, .58), 'FFF3D1', .006)
        for side in (-1, 1):
            board(h, 'Window frame', (side*1.04, -.04, .74), (.124, .148, .79), oak)
            board(h, 'Window frame', (0, -.04, .74+side*.344), (2.12, .148, .115), oak)
        box('Brass window latch', (0, -.14, .463), (.26, .07, .047), brass, .019)
    elif id == 'bathroomMirror':
        cylinder('Wall backplate', (0, 0, .78), .735, .106, 'B26A38', rotation=FRONT)
        torus('Turned oak rim', (0, -.047, .78), .666, .075, 'CF884E', rotation=FRONT)
        glass = h['material']('Silvered mirror', 'B5CBD0', .17, .45)
        cylinder('Mirror', (0, -.059, .78), .6, .02, glass, rotation=FRONT)
        for x, w, length in ((-.18, .092, .86), (-.025, .034, 1.03)):
            stripe = box('Glass sheen', (x, -.071, .86), (w, .005, length), 'E0EBE8', .002)
            stripe.rotation_euler.y = .53
    elif id == 'bathroomHangingTowel':
        cylinder('Wall backplate', (0, 0, .702), .067, .055, brass, rotation=FRONT)
        sphere('Hook', (0, -.095, .702), (.047, .10, .047), brass)
        linen(h, 'Cornflower towel', (0, -.106, .138), .77, 1.12, '679FC1', True)
    elif id == 'bathroomSmallShelf':
        board(h, 'Wall shelf', (0, 0, .028), (1.88, .42, .116), veneer('D79A59'))
        # Keep the middle of the board usable for the player's own lamp or decor.
        for x, size, shade in ((-.77, 1.12, '7CABC0'), (-.51, 1.35, '8EA478'),
                               (.51, 1.07, '648878'), (.77, 1.54, 'B9BF8C')):
            toiletries(h, x, .063, .087, size, shade)
        box('Rose soap', (-.65, -.115, .13), (.23, .15, .076), 'E29A9C', .032)
    elif id == 'bathroomLaundryHamper':
        cylinder('Woven hamper', (0, 0, .279), .332, .54, 'AC683B')
        for j in range(10):
            torus('Willow band', (0, 0, .049+j*.053), .33, .023, ('D79955', 'E3AC6A')[j%2])
        for i in range(22):
            a = i * math.tau / 22
            cylinder('Rush', (.343*math.cos(a), .343*math.sin(a), .28), .013, .524, 'C58341')
        torus('Basket rim', (0, 0, .556), .334, .033, 'D6974F')
        for i, shade in enumerate(('C96F71', 'E5AA6B', 'D5BED6')):
            roll = box('Soft laundry', (-.151+i*.14, .02, .557+i*.012), (.214, .454, .14), shade, .067)
            roll.rotation_euler.y = -.24 + .22*i
        curve('Draped laundry', [(.126, -.19, .613), (.133, -.336, .617), (.161, -.36, .424)], .058, '99B774')
    elif id == 'bathroomTowelStand':
        wood = veneer('BC7242')
        for x in (-.406, .406):
            for y in (-.212, .212):
                cylinder('Rounded oak leg', (x, y, .273), .046, .54, 'B8703E')
        for z in (.154, .52):
            board(h, 'Linen rack', (0, 0, z), (.894, .483, .076), wood)
        for x in (-.235, 0, .235):
            cylinder('Rolled towel', (x, 0, .317), .108, .398, 'FCF1E1', rotation=FRONT)
            torus('Towel roll seam', (x, -.20, .317), .064, .009, 'CFB4A3', rotation=FRONT)
        for i, shade in enumerate(('C06657', 'E9BA84', '72A392')):
            book = box('Folded washcloth', (-.206, .023, .59+i*.068), (.31, .285, .067), shade, .026)
            book.rotation_euler.z = .12*i
        toiletries(h, .128, .06, .558, 1.15, '305E4B')
        toiletries(h, .295, -.079, .558, .91, '883C34')
    else:
        raise ValueError('Unknown bathroom fitting ' + id)
