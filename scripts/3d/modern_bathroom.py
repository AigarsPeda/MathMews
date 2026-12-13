"""Warm stone, oiled oak and dark metal for the modern bathroom."""
import math

import bpy
import numpy as np

from bathroom_additions import add_bathroom_controls, build_bathroom_addition
from bathroom_suite import board, surface, toiletries
from graphite_kitchen import marble
from interior_details import project, veneer
from living_room import loft
from loft_kitchen import lathe
from room_finishes import rgb, texture_material

INK = '352F29'
FRONT = (math.pi / 2, 0, 0)


def oak():
    return veneer('986942', .94)


def fitting(h):
    return h['material']('Dark mixer', INK, .28, .56)


def votive(h, x, y, z, size):
    cylinder = h['cylinder']
    cylinder('Amber glass', (x,y,z+.064*size), .074*size, .128*size, 'CC924F')
    cylinder('Wax', (x,y,z+.127*size), .063*size, .007*size, 'FFF0CB')
    cylinder('Wick', (x,y,z+.139*size), .005*size, .022*size, INK)
    flame = h['material']('Beeswax flame', 'FFDB83', .45)
    node = flame.node_tree.nodes['Principled BSDF']
    node.inputs['Emission Color'].default_value = (1,.56,.14,1)
    node.inputs['Emission Strength'].default_value = 2
    h['sphere']('Votive flame', (x,y,z+.168*size), (.017*size,.017*size,.033*size), flame)


def planter(h, x, y, z, size, trailing=False):
    """Folded leaves share one low-poly mesh, even on the long hanging vines."""
    lathe(h, 'Stoneware pot', (x,y,z), 'A78D70',
          [(a*size,b*size) for a,b in [(0,.083),(.016,.09),(.18,.115),(.186,.107),(.165,.102)]])
    h['cylinder']('Potting soil', (x,y,z+.17*size), .101*size, .012*size, '483323')
    vertices, faces, shades = [], [], []

    def leaf(p, angle, reach, drop, width, tint):
        start = len(vertices)
        c, s = math.cos(angle), math.sin(angle)
        for t, w in [(0,.025),(.31,.91),(.54,1),(.8,.60),(1,.015)]:
            for side in (-1,0,1):
                u, v = t*reach, side*width*w
                lift = (.022 * abs(side) + .03) * w
                vertices.append((p[0]+u*c-v*s, p[1]+u*s+v*c, p[2]-t*drop+lift))
        for j in range(4):
            for k in range(2):
                i = start + j*3 + k
                faces.append((i,i+3,i+4,i+1))
                shades.append(tint)

    for i in range(23):
        angle = i*2.4
        reach = .26-i*.0075
        leaf((0,0,.17), angle, reach, .06-.011*i, .055, i % 4)
    if trailing:
        for j, count in enumerate([8,12,6]):
            def point(t):
                return (.10*(j-1)+.027*math.sin(1.3*t+j), -.20-.038*math.sin(t*.36), .16-.066*t)
            path = [(0,0,.19)] + [point(i) for i in range(count)]
            h['curve']('Ivy stem', [(x+a*size,y+b*size,z+c*size) for a,b,c in path], .007*size, '526038')
            for i in range(count):
                leaf(point(i), -.58 if (i+j)%2 else -2.57, .086, .11, .047, (i+j)%4)
    mesh = bpy.data.meshes.new('Ivy')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('Potted foliage', mesh)
    bpy.context.collection.objects.link(obj)
    obj.location, obj.scale = (x,y,z), (size,)*3
    for tint in ('3B5429','758835','576A2A','93A547'):
        mesh.materials.append(h['material'](tint))
    for poly, tint in zip(mesh.polygons, shades):
        poly.material_index = tint
        poly.use_smooth = True


def bath_fittings(h, top, water, shell):
    box, cylinder, curve = h['box'], h['cylinder'], h['curve']
    wood, black = oak(), fitting(h)
    cylinder('Inset foot', (0,0,.037), .433, .074, shell).scale.x = 2.03
    cylinder('Mixer foot', (-.59,-.727,.031), .09, .062, black)
    cylinder('Floor mixer', (-.59,-.727,.54), .031, 1.03, black)
    curve('Bath tap', [(-.59,-.727,1.01),(-.59,-.69,1.123),(-.59,-.51,1.135),
                       (-.59,-.35,1.115),(-.59,-.341,1.062)], .025, black)
    cylinder('Tap control', (-.59,-.776,.91), .049, .084, black, rotation=FRONT)
    box('Slim lever', (-.59,-.823,.98), (.029,.022,.18), black, .01)
    # Slide the caddy to one end, clear of the washing contact and the spout.
    for y in (-.57,.57):
        board(h,'Tray runner',(.659,y,top+.018),(.433,.063,.036),wood,.008)
    for i in range(5):
        board(h,'Bath caddy slat',(.487+i*.086,0,top+.055),(.079,1.268,.038),wood,.009)
    for y in (-.632,.632):
        board(h,'Caddy end',(.659,y,top+.063),(.437,.035,.063),wood,.007)
    planter(h,.667,-.418,top+.074,.70)
    votive(h,.694,.096,top+.074,1.01)
    box('Soap tray',(.634,.369,top+.099),(.21,.247,.05),'CC9862',.019)
    box('Oat bar',(.634,.369,top+.143),(.15,.193,.06),'FFF1D8',.027)
    add_bathroom_controls('bath',h,(-.10,0,water-.32),water,(-.59,-.341,1.055))


def bath(h):
    build_bathroom_addition('bathroomBathSpa', h, spa_fittings=bath_fittings)


def shower(h):
    box, cylinder, curve = h['box'], h['cylinder'], h['curve']
    wood, black = oak(), fitting(h)
    box('Shadow tray',(0,0,.047),(2.68,1.46,.094),'503C2C',.021)
    for i in range(10):
        board(h,'Teak duckboard',(0,(i-4.5)*.145,.112),(2.665,.139,.04),wood,.009)
    box('Drain slot',(.93,.584,.133),(.53,.052,.006),INK,.002)
    glass = h['material']('Smoked glass','89A49A',.15,.22)
    glass.diffuse_color = (*glass.diffuse_color[:3],.125)
    glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .125
    glass.surface_render_method = 'DITHERED'
    # The right opening runs the full height of the screen and faces the room.
    for x,y,w,d in ((-.648,-.697,1.336,.015),(1.322,0,.015,1.411)):
        box('Shower glass',(x,y,1.458),(w,d,2.644),glass,.004)
        for z in (.146,2.782):
            box('Glass trim',(x,y,z),(max(.021,w),max(.021,d),.021),black,.004)
    for x,y in ((-1.32,-.697),(.018,-.697),(1.322,-.697),(1.322,.704)):
        box('Screen edge',(x,y,1.458),(.021,.021,2.667),black,.004)
    cylinder('Riser',(.628,.599,1.91),.023,1.64,black)
    for z in (1.14,2.57):
        cylinder('Wall boss',(.628,.661,z),.066,.13,black,rotation=FRONT)
    curve('Rain arm',[(.628,.599,2.685),(.628,.581,2.776),(.628,.44,2.788),
                      (.628,.074,2.777),(.628,.06,2.671)],.019,black)
    box('Rain head',(.628,.06,2.64),(.372,.37,.056),black,.018)
    box('Spray plate',(.628,.06,2.605),(.329,.333,.016),'787067',.007)
    cylinder('Thermostat',(.628,.544,1.14),.046,.48,black,rotation=(0,math.pi/2,0))
    curve('Shower hose',[(.738,.52,1.13),(.608,.414,.67),(.328,.379,.68),(.320,.385,1.64)],.013,black)
    curve('Handset rail',[(.628,.593,1.77),(.428,.593,1.77),(.323,.393,1.77)],.018,black)
    cylinder('Handset',(.323,.39,1.78),.032,.32,black)
    box('Hand shower',(.323,.357,1.992),(.091,.059,.21),black,.026).rotation_euler.x=.30
    box('Niche backing',(-.936,.705,1.25),(.69,.049,.65),'785C45',.012)
    for z in (.942,1.566):
        board(h,'Niche lip',(-.936,.576,z),(.719,.295,.043),wood,.01)
    for x in (-1.267,-.606):
        board(h,'Niche edge',(x,.576,1.252),(.043,.292,.599),wood,.009)
    for i, col in enumerate(('ECE0CA','B58851','707A54')):
        toiletries(h,-1.13+i*.189,.539,.964,(.95,1.31,1.10)[i],col)
    add_bathroom_controls('shower', h, (.628,.015,.136), outlet=(.628,.06,2.59))


def vanity(h):
    box, cylinder, curve = h['box'], h['cylinder'], h['curve']
    wood, black = oak(), fitting(h)
    porcelain = h['material']('Honed porcelain', 'FFF6EA', .21)
    for x in (-1.184,1.184):
        for y in (-.406,.406):
            box('Steel foot',(x,y,.089),(.054,.054,.178),black,.012)
    board(h,'Base',(0,0,.186),(2.55,.98,.068),wood,.015)
    board(h,'Back',(0,.469,.615),(2.55,.043,.818),wood,.01)
    for x in (-1.244,-.598,.598,1.244):
        board(h,'Divider',(x,0,.599),(.054,.982,.812),wood,.012)
    for s in (-1,1):
        x = .921*s
        board(h,'Linen shelf',(x,-.01,.595),(.605,.955,.042),wood,.008)
        for i,col in enumerate(('555C3D','969974','707F50')):
            box('Folded towels',(x,-.143,.67+i*.099),(.486,.613,.101),col,.046)
        box('Basket',(x,-.116,.371),(.503,.634,.277),'986D49',.034)
        for i in range(6):
            box('Wicker rows',(x,-.435,.263+i*.042),(.493,.018,.030),'C6A16E',.008)
        for i in range(9):
            box('Wicker weave',(x+(i-4)*.053,-.446,.37),(.009,.007,.244),'B48451',.002)
        box('Basket handle',(x,-.455,.425),(.138,.012,.044),'55371E',.006)
        leaf=box('Cabinet door',(s*.282,-.477,.599),(.551,.057,.77),wood,.012)
        project(leaf,(2,0))
        box('Door handle',(s*.083,-.53,.929),(.133,.059,.028),black,.008)
    board(h,'Interior shelf',(0,.02,.572),(1.14,.86,.036),wood,.008)
    project(box('Limestone counter',(0,0,1.04),(2.617,1.047,.082),marble(),.022))
    # A continuous curved lip and recessed, sloped bowl.
    def ring(x,y,z):
        def power(c):
            return math.copysign(abs(c)**.34,c)
        return [(x*power(math.cos(i*math.tau/64)),y*power(math.sin(i*math.tau/64))-.094,z)
                for i in range(64)]
    surface(h,'Ceramic basin',[ring(*r) for r in (
        (.467,.26,1.08),(.505,.308,1.121),(.529,.322,1.305),(.526,.32,1.325),
        (.489,.284,1.324),(.478,.273,1.302),(.433,.23,1.182),(.314,.163,1.153),(.001,.001,1.14)
    )],porcelain,True)
    cylinder('Drain',(0,-.045,1.153),.054,.012,black)
    box('Mixer post',(0,.34,1.296),(.066,.065,.431),black,.014)
    box('Water spout',(0,.165,1.514),(.067,.37,.056),black,.009)
    box('Spout lip',(0,-.015,1.49),(.06,.035,.038),black,.008)
    box('Faucet lever',(.076,.33,1.39),(.103,.024,.044),black,.006)
    for side in (-1,1):
        board(h,'Stone dish',(side*.91,.165,1.108),(.519,.358,.055),wood,.022)
    planter(h,-1.035,.162,1.135,.91)
    planter(h,-.775,.159,1.135,.656)
    toiletries(h,.803,.157,1.135,1.11,'5A3825')
    curve('Pump',[(.803,.157,1.484),(.803,.157,1.531),(.719,.157,1.528)],.014,black)
    cylinder('Toothbrush holder',(1.019,.175,1.234),.083,.198,porcelain)
    for i in (-1,1):
        cylinder('Bamboo brush',(1.019+i*.037,.175,1.366),.013,.27,'CC965F',rotation=(0,i*.18,0))
        box('Bristles',(1.019+i*.063,.166,1.484),(.036,.039,.079),'FFFCE4',.01)


def mirror(h):
    # Sample quarter circles in the face plane so the thin frame has soft corners.
    def panel(name,w,height,y,d,material):
        def edge(a,depth):
            corner = round(a*32/math.tau) // 8
            r = .114
            angle = (corner + (a*32/math.tau-corner*8)/7)*math.pi/2
            return ((w/2-r)*(1 if corner in (0,3) else -1)+r*math.cos(angle),
                    (height/2-r)*(1 if corner < 2 else -1)+r*math.sin(angle),depth)
        obj = loft(h,name,(0,y,.64),material,[(-d/2,),(d/2,)],32,edge)
        obj.rotation_euler.x=math.pi/2
        for p in obj.data.polygons[-2:]:
            p.use_smooth=False
        return obj
    panel('Mirror halo',1.685,1.245,-.038,.076,'FFEDC0')
    panel('Rim',1.605,1.165,-.084,.049,h['material']('Bronze surround','705136',.29,.56))
    # Filament has no live reflection of the opposite wall. Bake a soft window
    # reflection into the silvering so it also reads as glass without a light.
    if h['__name__'] == '__native_assets__':
        y,x = np.mgrid[0:128,0:176]
        a = (x - .67*y)/176
        sheen = .19 * np.exp(-((a-.08)/.135)**2) + .11 * np.exp(-((a-.248)/.018)**2)
        pixels = rgb('A3A29C') + (sheen + .105 * (1-y/128))[:,:,None]
        glass = texture_material('Silvered glass',pixels,np.zeros_like(a),.28)
        glass.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .37
    else:
        glass = h['material']('Silvered glass','D9D5C9',.095,.91)
    project(panel('Mirror glass',1.563,1.123,-.112,.016,glass),(0,1))


def ledge(h):
    wood=oak()
    h['box']('Recess behind slats',(0,-.02,.306),(3.062,.039,.514),'513926',.004)
    for i in range(29):
        slat=h['box']('Fluted oak',((i-14)*.106,-.063,.306),(.086,.069,.514),wood,.008)
        project(slat,(2,0))
    board(h,'Floating oak shelf',(0,-.211,.069),(3.112,.422,.087),wood,.014)
    h['box']('Oak shelf diffuser',(0,-.217,.019),(2.968,.072,.022),'FFE8AA',.007)
    planter(h,-1.245,-.253,.113,1.16,True)
    planter(h,.554,-.234,.113,.776)
    votive(h,.979,-.221,.113,1.27)
    votive(h,1.246,-.261,.113,.85)


def botanical(h):
    wood,box=oak(),h['box']
    board(h,'Wall backplate',(0,-.021,.113),(1.493,.042,.118),wood,.011)
    board(h,'Candle ledge',(0,-.181,.059),(1.579,.363,.087),wood,.012)
    board(h,'Botanical frame',(.038,-.049,.921),(.864,.066,1.071),wood,.014)
    box('Cotton paper',(.038,-.088,.921),(.794,.018,.998),'F7E9CD',.005)
    h['curve']('Fern stalk',[(.164,-.103,.534),(.093,-.103,.827),(-.116,-.103,1.276)],.009,'405134')
    for i in range(6):
        x,z=.114-i*.039,.717+i*.095
        for sign in (-1,1):
            o=h['sphere']('Fern leaf',(x+sign*.087,-.107,z+.042*sign),(.117-i*.006,.006,.036),'587045' if i%2 else '425431')
            o.rotation_euler.y=sign*-.49
    planter(h,-.539,-.211,.103,1.01)
    votive(h,.284,-.204,.103,.971)
    votive(h,.552,-.203,.103,1.351)


def window(h):
    box = h['box']
    frame=h['material']('Garden frame',INK,.39,.39)
    box('Window glass',(0,-.061,.675),(1.126,.024,1.202),'CCDFCD',.009)
    for sign in (-1,1):
        box('Window jamb',(sign*.598,-.063,.675),(.077,.126,1.35),frame,.009)
        box('Frame rail',(0,-.063,.675+sign*.637),(1.135,.125,.076),frame,.009)
    box('Window muntin',(0,-.112,.675),(.032,.026,1.198),frame,.004)
    box('Window crossbar',(0,-.114,.706),(1.121,.026,.031),frame,.004)
    box('Sill',(0,-.184,.033),(1.431,.369,.064),'D6C7AF',.011)
    planter(h,-.508,-.232,.066,.969,True)


SPA_MODELS = {
    'bathroomBathSpa':bath, 'bathroomShowerSpa':shower, 'bathroomSpaVanity':vanity,
    'bathroomMirrorSpa':mirror, 'bathroomLightLedge':ledge, 'bathroomBotanicalShelf':botanical,
    'windowSpa':window,
}
