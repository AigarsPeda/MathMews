"""One shared roofless wall trim and three interchangeable outdoor finishes.

Blender Z is up. Along either wall, t runs from the inside corner towards
the open end. Depth is measured across the board, positive into the room.
"""
from math import cos, sin, tau

import bmesh
import bpy
import numpy as np

from room_finishes import rgb, texture_material

TOP = 2.91
CENTRE = -2.485
HALF_WIDTH = .18


def point(side, t, depth, height):
    c = CENTRE + depth
    return (c, -t, height) if side else (t, -c, height)


def mesh(name, vertices, faces, material, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    for face in data.polygons:
        face.use_smooth = smooth
    data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def combine(name, parts):
    """Keep one renderable per layer, with all transforms baked except the ripples."""
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj = bpy.context.object
    obj.name = name
    return obj


def oak():
    # Long, continuous grain wrapped around a rounded board.
    y, x = np.mgrid[0:64, 0:512]
    wave = y + 1.4 * np.sin(.022*x + .09*y) + .5 * np.cos(.057*x)
    grain = .024 * np.sin(wave * .8) - .035 * np.maximum(0, np.cos(wave * 1.57))**4
    grain += .014 * np.cos(wave * .31 + .01*x)
    return texture_material('Honey oak', rgb('C08C5F') + grain[..., None], grain * .6, .54)


def build_trim(art):
    layers = []
    wood = oak()
    paint = art.material('Ivory painted edges', 'F7EAD6', .55)
    for side in range(2):
        parts = []
        # The added thickness is on the outside of the original 0.17 wall.
        # A continuous end face conceals the joint with the wallpaper mesh.
        for t, depth, width, length in [(0, -.098, .115, 5), (2.49, -.029, .274, .055)]:
            dims = (width, length, 2.78) if side else (length, width, 2.78)
            parts.append(art.box('Wall return', point(side, t, depth, 1.38), dims, paint, .018))
        a = HALF_WIDTH
        corners = [(CENTRE-a, -a), (2.526, -a), (2.526, a), (CENTRE+a, a)]
        board = mesh('Mitred oak', [point(side,t,u,h) for h in (2.751, TOP) for t,u in corners],
                     [(0,1,2,3), (4,5,6,7)] + [(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)], wood, False)
        uv = board.data.uv_layers.new()
        for loop in board.data.loops:
            i = loop.vertex_index
            t, u = corners[i % 4]
            uv.data[loop.index].uv = ((t+2.67)/5.21, .5 + u*1.6 + (.23 if i < 4 else 0))
        bevel = board.modifiers.new('Soft edges', 'BEVEL')
        bevel.width, bevel.segments = .034, 4
        board.modifiers.new('Stable highlights', 'WEIGHTED_NORMAL')
        parts.append(board)
        layers.append(combine('Wall trim ' + 'NW'[side], parts))
    return layers


def loft(side, rings, material):
    n = len(rings[0])
    faces = [tuple(range(n)), tuple(range(n*(len(rings)-1), n*len(rings)))]
    for row in range(len(rings)-1):
        for i in range(n):
            a, b = row*n + i, row*n + (i+1) % n
            faces.append((a,b,b+n,a+n))
    return mesh('Bank', [point(side,*p) for ring in rings for p in ring], faces, material)


def bead(side, t, u, h, size, material):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=point(side,t,u,h))
    obj = bpy.context.object
    obj.scale = size[0], size[0], size[1]
    obj.data.materials.append(material)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def snow(art):
    powder = art.material('Fresh snow', 'F8FCFF', .93)
    layers = []
    # Vary the scalloped outline and depth independently. The larger drifts
    # curl over the edge rather than hovering above the flat board.
    banks = [
        [(-2.14,.42,.14), (-1.42,.19,.075), (-.50,.65,.185), (.47,.18,.07), (1.43,.57,.14), (2.19,.15,.07)],
        [(-1.65,.56,.165), (-.75,.16,.07), (-.03,.43,.115), (.98,.32,.13), (1.91,.49,.155)],
    ]
    for side, runs in enumerate(banks):
        parts = []
        for t, length, height in runs:
            width = min(.19, .053 + length*.29)
            rings = []
            for radius, level in [(.94,-.1),(1,.2),(.90,.54),(.68,.83),(.36,.98),(.09,1)]:
                ring = []
                for i in range(40):
                    angle = tau*i/40
                    x = cos(angle)*radius
                    y = sin(angle)*radius
                    wave = sin(8*x+t) + .5*cos(17*x+2*t)
                    edge = y*width*(1 + .14*wave + .07*cos(9*angle)) + .019*sin(5*x+t)
                    drop = max(0, abs(edge)-.153)
                    z = TOP + height*level*(1 + .10*wave) - drop*1.14
                    ring.append((t+x*length, edge, z))
                rings.append(ring)
            parts.append(loft(side, rings, powder))
            for sign in (-1, 1):
                size = .025 + height*.15
                parts.append(bead(side,t+sign*(length+.043),.069*sign,TOP,(size,size*.72),powder))
        layers.append(combine('snow ' + 'NW'[side], parts))
    return layers


def rain(art):
    water = art.material('Reflected sky', '8ECCE0', .14, .22)
    glint = art.material('Silver ripple', 'D5F6FF', .21)
    layers, ripples = [], []
    pools = [[(-2.01,.26),(-.83,.54),(.22,.18),(1.45,.58)],
             [(-2.12,.21),(-1.21,.41),(.02,.53),(.99,.16),(1.82,.42)]]
    for side, runs in enumerate(pools):
        parts = []
        for t,length in runs:
            rings = []
            for radius, depth in [(.98,-.004),(1,.009),(.93,.021),(.78,.023)]:
                ring = []
                for i in range(48):
                    angle = tau*i/48
                    x = radius*cos(angle)
                    y = radius*sin(angle) * (.056 + min(.071, length*.17) + .022*cos(11*x+t) + .012*sin(7*angle+t))
                    ring.append((t+length*x, y+.014*sin(7*x+t), TOP+depth))
                rings.append(ring)
            parts.append(loft(side,rings,water))
            for k, size in enumerate([.043,.025,.033]):
                parts.append(bead(side,t+length+.078+k*.074,.085*cos(k*4+t),TOP,(size,size*.78),water))
            if length > .4:
                bpy.ops.mesh.primitive_torus_add(major_segments=24,minor_segments=6,major_radius=.083,
                    minor_radius=.012,location=point(side,t,0,TOP+.026))
                ripple = bpy.context.object
                ripple.name = 'Ripple ' + str(len(ripples))
                ripple.data.materials.append(glint)
                ripples.append(ripple)
        layers.append(combine('rain ' + 'NW'[side], parts))
    return layers + ripples


def leaves(art):
    colors = [art.material('Maple '+color, color) for color in ('DC5428','FFC332','EF8520','B9401B','B2A334')]
    stem = art.material('Autumn veins','FFCA63')
    layers = []
    # Clusters of folded maple and slender birch leaves, with little open gaps.
    runs = [[-2.22,-1.94,-1.78,-1.22,-.7,-.42,-.19,.03,.68,1.08,1.35,1.54,2.1,2.28],
            [-1.98,-1.72,-1.15,-.95,-.71,-.19,.31,.52,.78,1.29,1.79,1.94,2.17]]
    for side, positions in enumerate(runs):
        parts = []
        for i,t in enumerate(positions):
            angle = i*2.39 + 1.1 + side
            length = .169 + .045*cos(i*4.3)
            offset = .044*sin(i*3.7)
            def local(x, y, z):
                return point(side,t+length*(x*cos(angle)-y*sin(angle)),
                             offset+length*(x*sin(angle)+y*cos(angle)),TOP+.002+z*length)
            maple = [(1,0),(.54,.24),(.64,.47),(.20,.36),(.12,.87),(-.10,.66),
                     (-.48,.84),(-.45,.42),(-.84,.32),(-.68,0)]
            birch = [(1,0),(.61,.26),(.14,.46),(-.35,.41),(-.77,.23),(-.91,0)]
            outline = maple if i%3 else birch
            outline = outline + [(x,-y) for x,y in reversed(outline[1:-1])]
            vertices = [local(0,0,.13)] + [local(x,y,.035+.28*y*y+.3*max(0,x)**3) for x,y in outline]
            blade = mesh('Folded leaf', vertices, [(0,j+1,(j+1)%len(outline)+1) for j in range(len(outline))],
                         colors[(i*3+side)%len(colors)], False)
            blade.modifiers.new('Leaf thickness', 'SOLIDIFY').thickness = .009
            parts.append(blade)
            vein = mesh('Midrib', [local(x,y,z) for x,z in [(-1.14,.04),(-.64,.08),(0,.164),(.68,.30)]
                                  for y in (-.044,.044)], [(i,i+1,i+3,i+2) for i in (0,2,4)], stem, False)
            vein.modifiers.new('Stem thickness', 'SOLIDIFY').thickness = .004
            parts.append(vein)
        layers.append(combine('leaves ' + 'NW'[side], parts))
    return layers


def build(art):
    # Move the board, its painted backing and its weather as a single unit.
    layers = build_trim(art) + snow(art) + leaves(art) + rain(art)
    for side in 'NW':
        root = bpy.data.objects.new('Cornice ' + side, None)
        bpy.context.collection.objects.link(root)
        for obj in layers:
            if obj.name.endswith(' ' + side):
                obj.parent = root
            elif obj.name.startswith('Ripple ') and (abs(obj.location.x - CENTRE) < .001) == (side == 'W'):
                obj.parent = root
        layers.append(root)
    return layers


def render_overlays(art, directory):
    """Match the orthographic camera of simple graphics, masking the wall backs."""
    scene = art.room({'id': 'room1', 'preview': True})
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.is_holdout = True
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 94
    scene.render.resolution_percentage = 75
    directory.mkdir(exist_ok=True)
    layers = build(art)
    for weather in ('clear', 'rain', 'snow', 'leaves'):
        for obj in layers:
            obj.hide_render = obj.name[:-2] not in ('Wall trim', weather)
        art.render(directory / (weather + '.webp'))
