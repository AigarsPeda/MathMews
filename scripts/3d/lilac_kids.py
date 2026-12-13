"""Soft seating, study accessories and prints for the lilac reading room."""
import math
import numpy as np

from interior_details import project, weave
from living_room import loft, scatter, turned
from modern_living import fabric, pad
from room_finishes import rgb, texture_material

PORCELAIN = 'F4EDE7'
MAPLE = 'DAAB7C'
VIOLET = '9484CB'
MINT = '79BEBA'
PEACH = 'F3A599'
LEMON = 'F7CD69'


def pillow_fabric(pattern):
    v, u = np.mgrid[0:1:128j, 0:1:128j]
    colors = np.full((128,128,3), rgb('FFF2DB'))
    if pattern == 'trellis':
        colors[np.minimum(abs((u+v)*4 % 1-.5), abs((u-v)*4 % 1-.5)) < .082] = rgb(LEMON)
    elif pattern == 'mosaic':
        tiles = np.array([rgb(c) for c in (PEACH, 'E7B5D0', 'FFE5A8', MINT, 'FFEBDA')])
        colors = tiles[(np.floor(5*(u+v)) + 2*np.floor(5*(u-v))).astype(int) % len(tiles)]
    else:
        colors[(9*u+5*v) % 1 < .46] = rgb(MINT)
    return weave('Pillow '+pattern, colors, np.random.default_rng(42))


def sofa(h):
    cloth = fabric('lilac', 'A19CDE')
    pad(h, 'Upholstered base', (0,0,.235), (2.78,1.22,.286), cloth, .27)
    pad(h, 'Upholstered back', (0,.515,.662), (2.775,.211,1.08), cloth, .23, True)
    pad(h, 'Seat cushion', (0,-.106,.515), (2.32,1.057,.37), cloth, .21)
    for sign in (-1, 1):
        for y in (-.446, .451):
            turned(h, 'Bun foot', (sign*1.229,y,0), (sign*1.229,y,.136), .05,.073,'885F4A')
        arm = pad(h, 'Rolled arm', (sign*1.272,0,.62), (1.22,.251,.966), cloth, .31, True)
        arm.rotation_euler.z = math.pi/2
        back = pad(h, 'Loose back', (.579*sign,.365,1.042), (1.154,.329,.749), cloth, .39, True)
        back.rotation_euler.x = -.168
    # Leave an unbroken landing strip at the front of the bench cushion.
    for pattern, x, y, tilt, turn in [('trellis',-.901,.147,-.22,.34),
                                     ('mosaic',-.617,.04,.112,.128),
                                     ('stripes',.873,.081,-.205,.09)]:
        pillow = scatter(h, (x,y,.974), .522, pillow_fabric(pattern), tilt, turn)
        project(pillow, (0,2))


def chair(h):
    cloth = fabric('marshmallow', 'F9EEE8')
    def round_seat(a, radius, z):
        return radius*math.cos(a), radius*math.sin(a)-.05, z
    base = loft(h, 'Seat', (0,0,0), cloth, [(.326,0),(.417,.027),(.478,.094),
                (.515,.234),(.50,.371),(.464,.451),(.407,.483),(.361,.486)], 48, round_seat)
    project(base)
    # Sweep an oval section around the back, dropping both ends into the seat.
    def back_section(a, t):
        theta = t*1.733
        rise = math.cos(t*math.pi/2)
        r = .417 + .098*math.cos(a)*(.65+.35*rise)
        z = .329 + (.148+.474*rise)*(.5+.5*math.sin(a))
        return r*math.sin(theta), r*math.cos(theta)-.047, z
    back = loft(h, 'Backrest', (0,0,0), cloth, [(i/18,) for i in range(-18,19)], 24, back_section)
    back['sweep_ring_size'] = 24
    project(back)
    scatter(h, (0,.237,.685), .405, VIOLET, -.126)


def bookcase(h):
    box = h['box']
    box('Recessed base', (0,0,.044), (1.119,.448,.088), 'C9AE97', .014)
    box('Back panel', (0,.236,1.208), (1.176,.026,2.284), 'DFCDBD', .006)
    for x in (-.568,.568):
        box('Upright', (x,0,1.22), (.054,.491,2.28), PORCELAIN, .01)
    for i in range(6):
        z = .104+i*.448
        box('Bookcase shelf', (0,0,z), (1.193,.495,.054), PORCELAIN, .009)
        if i in (2,4):
            for j in range(10):
                height = .24+.029*((j*3+i)%5)
                color = (MINT, 'C493B2', 'F3D0C6', LEMON, 'BBD7A4', VIOLET, PEACH)[(i+j)%7]
                x = -.47 + j*.097
                book = box('Novel', (x,0,z+.027+height/2), (.09,.299,height), color, .008)
                if j == 9:
                    book.rotation_euler.y = .22
                else:
                    box('Gilt band', (x,-.15,z+.088), (.075,.006,.013), 'FFE4AD', .002)
        elif i < 2:
            box('Canvas drawer', (0,-.022,z+.21), (1.032,.411,.356), 'C19980' if i == 0 else 'F1D9CE', .025)
            box('Leather pull', (0,-.235,z+.289), (.195,.02,.036), '875938', .009)
        elif i == 3:
            for j, color in enumerate((PEACH, 'F9E8C9', MINT)):
                album = box('Scrapbook', (-.269,-.02,z+.06+j*.068), (.451,.346,.065), color, .008)
                album.rotation_euler.z = (-.045,.085,-.067)[j]
            box('Wicker bin', (.256,0,z+.157), (.451,.357,.26), 'AF764E', .027)
            for k in range(8):
                box('Reed', (.078+k*.051,-.178,z+.16), (.016,.012,.231), 'C28D5A', .006)
            for k in range(4):
                box('Weft', (.256,-.183,z+.071+k*.062), (.428,.011,.024), 'EBB575', .005)
            box('Basket rim', (.256,0,z+.287), (.465,.37,.036), MAPLE, .012)


def meadow():
    # Project a small original hillscape into the screen's UVs.
    v, u = np.mgrid[0:1:128j, 0:1:256j]
    pixels = rgb('FFEACE')+(rgb('7EC9E9')-rgb('FFEACE'))*v[:,:,None]
    pixels[np.hypot((u-.754)*2,v-.722) < .117] = rgb('FFF4B0')
    for x, y, length in ((.22,.74,.15),(.39,.806,.08),(.81,.59,.11)):
        pixels[((u-x)/length)**2+((v-y)/.036)**2 < 1] = rgb('FFF9EE')
    for height, phase, color in [(.413,.05,'7DB1C1'),(.356,2.45,'67ADA0'),(.227,4.27,'ADD072'),(.106,1.9,'F4D774')]:
        pixels[v < height+.079*np.sin(u*6+phase)+.043*np.cos(u*11+phase)] = rgb(color)
    return texture_material('Meadow', pixels, np.zeros_like(u), .38)


def computer(h):
    box = h['box']
    box('Riser', (0,.132,.104), (1.204,.299,.043), PORCELAIN, .012)
    for sign in (-1,1):
        box('Riser foot', (.539*sign,.132,.047), (.045,.254,.094), MAPLE, .013)
        x = sign*.479
        box('Speaker cabinet', (x,.101,.223), (.17,.164,.196), PORCELAIN, .029)
        for y, r, color in ((.016,.063,'AA918D'),(.01,.048,'F2DAD6'),(.005,.023,'947F84')):
            h['cylinder']('Driver', (x,y,.226), r,.009,color,rotation=(math.pi/2,0,0))
    box('Stand', (0,.158,.15), (.318,.207,.048), 'D6CAC4', .016)
    box('Neck', (0,.184,.284), (.133,.053,.27), 'D6CAC4', .01)
    box('Monitor', (0,.139,.634), (1.259,.057,.639), PORCELAIN, .022)
    screen = box('Screen', (0,.108,.636), (1.209,.011,.587), meadow(), .005)
    project(screen,(0,2))
    box('Keyboard', (-.04,-.165,.026), (.799,.24,.052), PORCELAIN, .019)
    for row in range(4):
        for col in range(12):
            color = ('FDF7F0', 'FDF7F0', 'FDF7F0', 'FDF7F0', LEMON, 'B6B4E3', MINT)[(col+row//2)%7]
            box('Key', (-.388+col*.063,-.243+row*.052,.053), (.058,.046,.017), color, .006)
    h['sphere']('Mouse', (.505,-.159,.038), (.069,.094,.045), PORCELAIN)


def sunset(h):
    v, _ = np.mgrid[0:1:64j, 0:1:64j]
    for i, (bottom, top) in enumerate([('FA767C','FFDA78'),('82C6DC','4C86C5'),
                                       ('8EAEE6','625596'),('EF9875','A774B0')]):
        x, z = (i%2-.5)*.51, .788-.532*(i//2)
        h['box']('Canvas edge', (x,0,z), (.482,.036,.509), PORCELAIN, .008)
        colors = rgb(bottom) + (rgb(top)-rgb(bottom))*v[:,:,None]
        paint = texture_material('Dusk '+top, colors, np.zeros_like(v))
        obj = h['box']('Pigment', (x,-.019,z), (.468,.006,.492), paint, .002)
        project(obj,(0,2))


def pinboard(h):
    box = h['box']
    box('Birch frame', (0,0,.289), (.495,.052,.578), MAPLE, .019)
    box('Cork', (0,-.028,.289), (.459,.013,.534), 'AE7050', .006)
    for x,z,tilt,color in [(-.1,.363,-.11,MINT),(.096,.433,.12,LEMON),(.07,.205,-.095,PEACH)]:
        note = box('Note', (x,-.04,z), (.164,.008,.153), color, .003)
        note.rotation_euler.y = tilt
        h['sphere']('Pin', (x,-.052,z+.053), (.015,)*3, PORCELAIN)


def pencils(h):
    box = h['box']
    box('Notebook', (-.023,-.067,.014), (.338,.255,.028), VIOLET, .008)
    box('Pages', (-.023,-.067,.03), (.326,.246,.019), 'FFF6E5', .005)
    for j in range(7):
        h['torus']('Binding', (-.151+j*.043,.042,.026), .023,.004,'A08A77',rotation=(0,math.pi/2,0))
    turned(h,'Pencil',(-.132,-.162,.05),(.087,-.03,.05), .011,.011,LEMON)
    turned(h,'Tip',(.087,-.03,.05),(.122,-.009,.05), .011,.001,'835846')
    h['cylinder']('Cup', (.097,.146,.089), .076,.178,VIOLET)
    for i,color in enumerate((MINT,PEACH,LEMON,'879BD8')):
        a = i*math.pi/2+.451
        turned(h, 'Pen', (.097,.146,.075), (.097+.079*math.cos(a),.146+.079*math.sin(a),.294+i*.017), .012,.012,color)


LILAC_MODELS = {
    'sofaLilac': sofa, 'chairPebble': chair, 'shelfLibrary': bookcase,
    'computerMeadow': computer, 'kidsDuskPoster': sunset, 'kidsNotesPoster': pinboard,
    'kidsPencils': pencils,
}
