"""Linen, walnut and black steel pieces for the modern bedroom."""
import math
import random

import bpy
from mathutils import Vector

from bedroom_additions import wrap_back
from interior_details import project, veneer
from living_room import loft, scatter, turned
from modern_living import fabric, pad


STEEL = '39312F'


def bedding(h):
    # Only the fabric on top of the bed stretches with the sleep animation.
    # The drop down the sides stays the same length when the cat burrows.
    pivot = h['empty']('Bed cover lift', (0, 0, .58))
    pivot.scale.z = .15
    flax = fabric('flax', 'D5C4B5')
    fold = fabric('fold', 'B6A598')
    wool = fabric('wool', '514741', 30)

    def cloth(name, material, nx, ny, point, lift=False):
        vertices = [point(i/nx, j/ny) for j in range(ny+1) for i in range(nx+1)]
        faces = [(a, a+1, a+nx+2, a+nx+1) for j in range(ny)
                 for a in range(j*(nx+1), j*(nx+1)+nx)]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        h['finish'](obj, name, material, pivot if lift else None)
        uv = mesh.uv_layers.new()
        for face in mesh.polygons:
            face.use_smooth = True
            for index in face.loop_indices:
                row, col = divmod(mesh.loops[index].vertex_index, nx+1)
                uv.data[index].uv = (col/nx, row/ny)
        solid = obj.modifiers.new('Woven edge', 'SOLIDIFY')
        solid.thickness = .04 if lift else .012

    def blanket(u, v, layer):
        x = (u-.5)*1.68
        y = -1.04+1.41*v
        if layer == 'fold':
            y = .012+.37*v+.018*math.sin(5*x)
        if layer == 'wool':
            # Fan out the knit throw from one side towards the foot of the bed.
            y = -.83+.52*u + .31*v + .15*math.sin(math.pi*u)
        bulge = max(0, 1-(x/.84)**2)**1.4 * max(0, 1-((y+.335)/.705)**2)**.7
        wave = .046*math.sin(x*31+4*y)*math.cos(x*13-y*3)
        rise = (.423+wave)*bulge
        if layer == 'fold':
            rise += .06+.17*math.sin(math.pi*v)**.44
        if layer == 'wool':
            rise += .10+.054*math.sin(31*v-7*u)
        return x, y, rise

    pad(h, 'Quilt padded hem', (0,-.335,.50), (1.75,1.49,.16), flax, .13)
    for name, material, layer in [('Soft quilt cloth',flax,'flax'), ('Turned cuff',fold,'fold'),
                                  ('Diagonal throw',wool,'wool')]:
        cloth(name, material, 32, 24, lambda u,v: blanket(u,v,layer), True)
        for side in (-1, 1):
            def drape(u, v):
                x, y, z = blanket((side+1)/2, u if side == -1 else 1-u, layer)
                a = min(1, v*2)*math.pi/2
                edge = .096 + (.03 if layer != 'flax' else 0)
                fall = (.218 if layer == 'flax' else .248) + .014*math.cos(15*u)
                return (x+side*(edge*math.sin(a)+.008*v*math.cos(29*u)),
                        y, .58+.15*z-edge*(1-math.cos(a))-fall*max(0,2*v-1))
            cloth(name+' drop', material, 24, 10, drape)

    def foot(u,v):
        a = min(1,v*2)*math.pi/2
        return ((.5-u)*(1.68+.20*math.sin(a)), -1.04-.091*math.sin(a)+.008*v*math.sin(48*u),
                .58-.1*(1-math.cos(a))-(.195+.018*math.sin(21*u))*max(2*v-1,0))
    cloth('Rounded duvet foot', flax, 36, 10, foot)
    # Turn the duvet smoothly around the corners where the two hems meet.
    for side in (-1,1):
        def corner(u,v):
            angle = (u if side == 1 else 1-u)*math.pi/2
            a = min(1,2*v)*math.pi/2
            r = .099*math.sin(a)
            return (side*(.84+r*math.sin(angle)), -1.04-r*math.cos(angle),
                    .58-.10*(1-math.cos(a))-.214*max(0,2*v-1))
        cloth('Duvet corner',flax,8,10,corner)

    # A corner of the throw trails over the foot. The fringe hangs below the
    # mattress but clears the thin metal frame and the floor.
    def trailing(u,v):
        x = -.60+u*.58+v*.45
        y = -1.04+v*(.50+.33*u)
        _,_,z = blanket(x/1.68+.5, (y+1.04)/1.41, 'flax')
        return x, y, z+.092+.082*math.sin(u*29-4*v)+.072*math.sin(u*16)*v
    cloth('Gathered wool', wool,32,14,trailing,True)
    def fringe(u,v):
        x, y, z = trailing(u,0)
        a = min(1,2*v)*math.pi/2
        l = .128+.021*math.sin(29*u)
        return (x-.052*v, y-l*math.sin(a),
                .58+.15*z-.11*(1-math.cos(a))-(.12+.235*u+.027*math.cos(98*u))*max(2*v-1,0))
    cloth('Draped knit edge',wool,64,10,fringe)


def bed(h):
    for x in (-.861, .861):
        for y in (-1.054, .962):
            turned(h,'Steel leg',(x,y,0),(x,y,.216),.016,.021,STEEL)
    h['box']('Low bed rail',(0,0,.209),(1.834,2.222,.075),STEEL,.024)
    pad(h,'Padded headboard',(0,1.025,.618),(1.889,.185,1.025),
        fabric('headboard','645651'),.245,True).rotation_euler.x = -.058
    pad(h,'Mattress',(0,-.044,.378),(1.697,2.007,.285),'ECE1D3',.17)
    for side in (-1,1):
        for y,z,size,tilt,color in ((.766,.725,.68,-.46,'9C8C80'),(.502,.68,.59,-.76,'E5D9CC')):
            pillow = scatter(h,(side*.403,y,z),size,color,side*.038,-side*.028)
            pillow.scale = (1.19,.84,.74)
            pillow.rotation_euler.x = tilt
    bedding(h)


def panels(h):
    wood = veneer('BC977E',.57)
    h['box']('Wall backplate',(0,.016,1.02),(3.96,.024,2.035),'85664F',.005)
    for x in (-1.5,-.5,.5,1.5):
        panel = h['box']('Walnut panel',(x,-.008,1.02),(.986,.044,2.04),wood,.01)
        project(panel, (2,0))


def stand(h):
    wood = veneer('986F54',.65)
    for x in (-.331,.331):
        for y in (-.254,.254):
            h['box']('Upright',(x,y,.18),(.018,.018,.36),STEEL,.004)
        h['box']('Runner',(x,0,.012),(.021,.53,.024),STEEL,.005)
    h['box']('Crossbar',(0,.255,.012),(.68,.021,.024),STEEL,.005)
    h['box']('Drawer case',(0,0,.444),(.726,.557,.239),STEEL,.015)
    project(h['box']('Walnut drawer',(0,-.277,.441),(.704,.049,.21),wood,.014))
    h['box']('Rounded cabinet top',(0,0,.57),(.751,.607,.046),'493D37',.014)


def stool(h):
    wood = veneer('B37B50',.9)
    def twist(a, z):
        angle = a-2.7*z
        r = .232+.028*math.cos(5*angle)-.031*math.sin(math.pi*z/.454)
        return r*math.cos(a),r*math.sin(a),z
    obj = loft(h,'Carved pedestal',(0,0,0),wood,[(i*.022,) for i in range(22)],56,twist)
    project(obj,(2,0))
    project(h['cylinder']('Seat',(0,0,.467),.258,.041,wood))


def chair(h):
    cloth = fabric('boucle','D5C5B6')
    back = wrap_back(h,'Backrest',cloth,0)
    project(back)
    # The swept back wraps around a usable seat. Keep adjacent cross sections
    # together so the contact boxes follow the U instead of covering the seat.
    back['sweep_ring_size'] = 24
    pad(h,'Seat base',(0,-.05,.282),(.943,.83,.214),cloth,.79)
    pad(h,'Seat',(0,-.08,.431),(.94,.861,.246),cloth,.8)


def lamp(h):
    black = '322D2C'
    h['cylinder']('Lamp foot',(0,0,.019),.132,.038,black)
    turned(h,'Upright',(0,0,.021),(0,0,.54),.012,.011,black)
    turned(h,'Pivot arm',(.164,0,.454),(-.155,0,.636),.012,.014,STEEL)
    h['sphere']('Hinge',(0,0,.549),(.032,.032,.032),'B39772')
    turned(h,'Reading shade',(-.216,-.06,.543),(-.112,.018,.715),.065,.058,black)
    turned(h,'Reading diffuser',(-.22,-.063,.537),(-.215,-.059,.545),.047,.048,'FFF2C8')


def olive(h):
    rng = random.Random(37)
    def pot(a,z,r):
        return r*math.cos(a),r*math.sin(a),z
    loft(h,'Planter',(0,0,0),'49403A',[(0,.176),(.017,.20),(.08,.227),(.383,.245),
         (.401,.238),(.401,.221),(.341,.214)],40,pot)
    h['cylinder']('Soil',(0,0,.366),.217,.028,'503B29')
    def branch(points, radius):
        obj = h['curve']('Olive bough', points, radius, '796044')
        obj.data.resolution_u = 4
        obj.data.bevel_resolution = 1
    branch([(0,0,.366),(.053,0,.72),(-.02,.024,1.1),(0,0,1.62)],.016)
    # Batch the narrow, two-sided leaves by shade to keep the mobile draw count low.
    crowns = [([],[]) for _ in range(3)]
    for i in range(24):
        azimuth = i*2.4
        reach = rng.uniform(.31,.445)*(1-.68*(i/24)**2)
        start = Vector((.035-.06*math.sin(i/10),.013,.746+.031*i))
        end = start+Vector((reach*math.cos(azimuth),reach*math.sin(azimuth),rng.uniform(.24,.45)))
        mid = start.lerp(end,.48)-Vector((0,0,.064))
        branch([start,mid,end],.006)
        for j in range(26):
            az = 2.4*j+azimuth
            src = mid.lerp(end,j/26)
            vec = Vector((math.cos(az),math.sin(az),rng.uniform(-.45,1.4)))*rng.uniform(.076,.15)
            width = Vector((-math.sin(az),math.cos(az),.35))*.021
            spine = src+vec*.51+Vector((0,0,.014))
            points,faces = rng.choice(crowns)
            k = len(points)
            points.extend([src,spine-width,src+vec,spine+width,spine+Vector((0,0,.012))])
            for n in range(4):
                face = (k+n,k+4,k+(n+1)%4)
                faces.extend((face,tuple(reversed(face))))
    for (points,faces),color in zip(crowns,('657042','889456','485634')):
        mesh = bpy.data.meshes.new('Olive leaves')
        mesh.from_pydata(points,[],faces)
        mesh.update()
        obj = bpy.data.objects.new('Olive leaves',mesh)
        bpy.context.collection.objects.link(obj)
        h['finish'](obj,'Olive leaves',color)


BEDROOM_MODELS = {
    'bedroomBedLoft': bed, 'bedroomLoftPanel': panels, 'bedroomLoftStand': stand,
    'bedroomOakStool': stool, 'chairCove': chair, 'plantOlive': olive, 'lampTableReading': lamp,
}
