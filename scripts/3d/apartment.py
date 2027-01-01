"""Stepped apartment shell, built-ins and open doorways. Run blender -b -t 2 -P scripts/3d/apartment.py."""
from pathlib import Path
import json
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
dest = Path(__file__).resolve().parents[2] / 'assets/3d/apartment.glb'


def finish(name, hex_rgb):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [((int(hex_rgb[i:i+2], 16)/255+.055)/1.055)**2.4 for i in (0, 2, 4)] + [1]
    mat.roughness = .73
    return mat


plaster = finish('Warm plaster', 'F3EBE1')
trim = finish('Porcelain trim', 'FFF8EC')
stone = finish('Limestone', 'B8A99D')
edge = finish('Bronze reveal', '795D47')
wood = finish('Oak', 'C19060')
# Coordinates follow the game, with positive Z toward the front of the house.
def box(name, x, y, z, width, height, depth, material, bevel=.016):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -z, y))
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = width, depth, height
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if bevel:
        rounding = obj.modifiers.new('Round edges', 'BEVEL')
        rounding.width = bevel
        rounding.segments = 2
        rounding.harden_normals = True
        bpy.ops.object.modifier_apply(modifier=rounding.name)
        obj.modifiers.new('Normals', 'WEIGHTED_NORMAL')
        bpy.ops.object.modifier_apply(modifier='Normals')
    return obj


def combine(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.name = name


plan = json.loads((dest.parents[2] / 'data/apartment.json').read_text())
base = []
partitions = []
walnut = finish('Oiled walnut', '946546')
ash = finish('White oak', 'DFBF95')
inset = finish('Reveal', '60554A')
bronze = finish('Champagne bronze', 'BC8D54')
linen = finish('Linen', 'EEE2CF')
glass = finish('Morning sky', 'B1CCCF')
walls = {side: [] for side in 'NSEW'}

for room in [zone['bounds'] for zone in plan['zones'].values()] + [plan['landing']]:
    x0, z0, x1, z1 = room
    base.append(box('Slab', (x0+x1)/2, -.145, (z0+z1)/2, x1-x0, .28, z1-z0, stone, .004))

# Continuous sill through the recess beside the bathroom.
x0, z0, x1, z1 = plan['landing']
for n in range(7):
    base.append(box('Oak', x0+(n+.5)*(x1-x0)/7, .032, (z0+z1)/2, (x1-x0)/7, .07, z1-z0,
                    linen if n % 3 == 2 else ash, .004))


def run(x0, z0, x1, z1, outer=False, separate=None, retract_sill=False):
    vertical = x0 == x1
    x, z = (x0+x1)/2, (z0+z1)/2
    length = abs(x1-x0) + abs(z1-z0)

    def rail(y, thickness, h, color, radius=.012, span=length, offset=0):
        return box('Rail', x if vertical else x+offset, y, z+offset if vertical else z,
                   thickness if vertical else span, h, span if vertical else thickness, color, radius)

    if not outer:
        partitions.extend([rail(.62, .2, 1.12, plaster), rail(1.19, .23, .052, trim),
                     rail(.142, .235, .15, trim)])
        return
    side = ('E' if z1 > z0 else 'W') if vertical else ('N' if x1 > x0 else 'S')
    parts = walls[side] if separate is None else separate
    base.extend([rail(-.12, .32, .33, stone, span=length+.32),
                 rail(.055, .315, .064, edge, span=length+.315)])
    # Keep the foundation continuous under the moving chase facade.
    sill = partitions if retract_sill else base
    sill.extend([rail(.176, .31, .19, plaster, span=length+.31),
                 rail(.272, .33, .036, trim, span=length+.33)])
    parts.append(rail(2.78, .315, .085, trim, span=length+.3))
    # Expose glazed bays on the reverse view without screening the player.
    if length > 5 and side in 'ES':
        parts.extend([rail(2.58, .26, .34, plaster), rail(.43, .26, .39, plaster),
                      rail(.63, .34, .075, ash), rail(1.51, .09, 1.79, glass, span=length-.8)])
        for sign in (-1, 1):
            parts.append(rail(1.5, .26, 2.5, plaster, span=.53, offset=sign*(length-.3)/2))
        for i in range(5):
            parts.append(rail(1.52, .14, 1.8, inset, span=.064, offset=(i/4-.5)*(length-.84)))
    else:
        parts.append(rail(1.49, .24, 2.56, plaster, span=length+.24))


# The low partitions and door linings retract together for the chase camera.
# A stepped return closes each exposed end when its wallpaper panel drops.
facades = {}
for cut in plan['cutaways']:
    zone = plan['zones'][cut['room']]
    left, top, *_ = zone['bounds']
    dx, dz = zone.get('inset', [0, 0])
    x, z = left + dx, top + dz
    name = 'Cut-' + cut['target']
    if cut.get('exterior'):
        facades[x, z] = name
        continue
    vertical = cut['side'] == 'W'
    # Offset the first riser for a corner just beyond the furnished square.
    tx, tz, *_ = plan['zones'][cut['target']]['bounds']
    overhang = max(0, abs((x - tx) - (z - tz)) - 5)
    steps = []
    start = 0
    for distance, height in [(.34, 2.77), (.72, 2.23), (1.1, 1.71)]:
        end = distance + overhang
        center = (start + end) / 2
        for y, h, width, material in [((height+1.15)/2, height-1.15, .214, plaster),
                                      (height, .054, .235, trim)]:
            length = end - start + .008
            steps.append(box('Step', x if vertical else x+center, y, z+center if vertical else z,
                             width if vertical else length, h, length if vertical else width, material, .012))
        start = end
    combine(name, steps)

outline = plan['outline']
for a, b in zip(outline, outline[1:] + outline[:1]):
    if tuple(a) in facades:
        parts = []
        name = facades.pop(tuple(a))
        run(*a, *b, outer=True, separate=parts, retract_sill=name == 'Cut-trail')
        combine(name, parts)
    else:
        # Lower both sides of the inside corner. Otherwise the adjacent
        # cap alone forces a sudden camera lift halfway through the turn.
        run(*a, *b, outer=True, retract_sill=facades.get(tuple(b)) == 'Cut-trail')
assert not facades, 'Cutaway facade must start at an outline corner'
for section in plan['partitions']:
    run(*section)
for zone in plan['zones'].values():
    if 'entry' not in zone:
        continue
    x, z, side = zone['entry']
    dx, dz = (1, 0) if side == 'S' else (0, 1)
    base.append(box('Threshold', x, .073, z, 1.22 if dx else .21, .018, 1.22 if dz else .21, ash, .005))
    for sign in [-1, 1]:
        px, pz = x+sign*dx*.593, z+sign*dz*.593
        partitions += [box('Door lining', px, .693, pz, .104 if dx else .249, 1.27, .104 if dz else .249, walnut),
                 box('Trim', px, 1.33, pz, .115 if dx else .27, .049, .115 if dz else .27, ash)]

# Fitted joinery occupies the extra space outside the movable furnishings.
# The built-ins stop short of the passages and the cut edges of the camera.
# Lower the fitted cabinet with the partitions during trail playback.
def storage(x, z, count, h, tall, w, depth):
    partitions.extend([box('Shadow', x, .134, z, count*w-.08, .135, .452, inset),
                 box('Case', x, h/2+.1, z, count*w, h-.14, .51, walnut),
                 box('Worktop', x, h+.085, z, count*w+.038, .064, depth, ash)])
    for i in range(count):
        cx = x + w*(i-(count-1)/2)
        partitions.append(box('Panel', cx, h/2+.12, z+.261, w-.018, h-.18, .042, linen if tall else ash))
        partitions.append(box('Handle', cx+.23, min(1.1, h-.075), z+.303, .029, .23 if tall else .064, .03, bronze, .008))


cabinet = plan['kidsCabinet']
storage(cabinet['x'], cabinet['z'], cabinet['panels'], .715, False, cabinet['panelWidth'], cabinet['depth'])
combine('Base', base)
combine('Partitions', partitions)
for side, objects in walls.items():
    combine('Outer'+side, objects)

bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB', export_yup=True, export_animations=False)

# No bevels or baked skirting shadows at an open boundary. Fold UVs back
# across the inside of a finish, with identical grain positions on both
# sides of the joint. The renderer supplies each zone's selected material.
bpy.ops.wm.read_factory_settings(use_empty=True)
placeholder = finish('Floor finish', 'E8DDCB')
period = 4.65


def breaks(start, end):
    return [start] + [n*period for n in range(1, 5) if start < n*period < end] + [end]


def grain(distance):
    return .13 + .74 * abs((distance/period + 1) % 2 - 1)


for name, zone in plan['zones'].items():
    if 'entry' in zone:
        continue
    verts, faces = [], []
    areas = [zone['bounds']]
    if name == 'diningRoom':
        areas.append(plan['landing'])
    for x0, z0, x1, z1 in areas:
        xs, zs = breaks(x0, x1), breaks(z0, z1)
        for a, b in zip(xs, xs[1:]):
            for c, d in zip(zs, zs[1:]):
                faces.append(tuple(range(len(verts), len(verts)+4)))
                verts.extend([(a, -c, .069), (a, -d, .069), (b, -d, .069), (b, -c, .069)])
        # Give each panel a real underside and non-zero culling bounds.
        faces.append(tuple(range(len(verts), len(verts)+4)))
        verts.extend([(x0, -z0, .04), (x1, -z0, .04), (x1, -z1, .04), (x0, -z1, .04)])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        x, y, _ = verts[loop.vertex_index]
        uv.data[loop.index].uv = (grain(x), 1-grain(-y))
    mesh.materials.append(placeholder)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
bpy.ops.export_scene.gltf(filepath=str(dest.with_name('apartment-floor.glb')), export_format='GLB', export_yup=True,
                          export_animations=False, export_texcoords=True)
