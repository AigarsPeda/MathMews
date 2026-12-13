"""Coordinated modular kitchens, shared by shop thumbnails and native models."""
import math
import bpy
import numpy as np
from room_finishes import rgb, texture_material
from fridge_interior import add_fridge_interior
MODERN_KITCHEN_FINISHES = {
    'White': ('F0E9DF', 'EFE8DA', 'C1B9AD'),
    'Sage': ('99A46F', 'F9F1DF', 'B5A695'),
    'Navy': ('344B63', 'DDE0DE', 'A9B2B4'),
    'Charcoal': ('454A4A', 'D1C4B0', '998979'),
}
MODERN_KITCHEN_IDS = {
    'kitchenModern' + piece + finish
    for piece in ('Counter', 'FloorShelf', 'Sink', 'Induction', 'WallCabinet', 'Shelf', 'Fridge', 'Island')
    for finish in MODERN_KITCHEN_FINISHES
}


def marble(base, vein):
    """Warm limestone with branching grey veins, baked once per module."""
    y, x = np.mgrid[-1:1:128j, -1.5:1.5:192j]
    rng = np.random.default_rng(42)
    noise = sum(np.sin(x * i + np.sin(y * i * .73) * 2 + rng.uniform(0, math.tau))
                / i ** .92 for i in (4, 9, 17, 35, 68))
    ridge = np.sin(x * 4.7 - y * 3.4 + 3 * noise)
    fork = np.sin(x * 6.5 + y * 2.1 - 4 * noise + 1)
    mix = (.15 + noise * .34 + .45 * np.exp(-14 * abs(ridge))
           + .28 * np.exp(-17 * abs(fork)) + rng.normal(0, .026, x.shape))
    color = rgb(base) + (rgb(vein) - rgb(base)) * mix[:, :, None]
    return texture_material('Honey marble', color, mix * .045, .33)


def map_marble(slab):
    # Work in cabinet coordinates so the vein continues across the sink cutout.
    mesh = slab.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new()
    for face in mesh.polygons:
        side = max(range(3), key=lambda k: abs(face.normal[k]))
        for i in face.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[i].vertex_index].co + slab.location
            u, v = ((y, z), (x, z), (x, y))[side]
            uv.data[i].uv = (.5 + u / 2.7, .5 + v / 1.8)


def prepare_island(h, oak, brass):
    """A baking board and a tea setting sit at opposite ends of the breakfast bar."""
    box, cylinder, torus = h['box'], h['cylinder'], h['torus']
    celadon = h['material']('Glazed celadon', '8BC7BE', roughness=.24)
    # Leave the central 1.3 units clear for a mixer or a cat landing.
    box('Pastry board', (-.94, .04, 1.254), (.55, .55, .048), oak, .035)
    box('Board grip', (-.94, -.29, 1.254), (.19, .16, .04), oak, .018)
    cylinder('Rolling pin', (-.94, .10, 1.34), .062, .40, 'wood', rotation=(0, math.pi/2, 0))
    cylinder('Pin handles', (-.94, .10, 1.34), .03, .57, oak, rotation=(0, math.pi/2, 0))
    for x in (-.94, .94):
        cylinder('Dessert plate', (x, .59, 1.252), .17, .03, celadon)
        torus('Plate lip', (x, .59, 1.27), .16, .013, celadon)
    cylinder('Oak tea tray', (.94, .06, 1.25), .28, .038, oak)
    torus('Tray lip', (.94, .06, 1.28), .26, .021, oak)
    cylinder('Teacup', (.93, .07, 1.335), .092, .13, 'sage')
    cylinder('Tea', (.93, .07, 1.399), .077, .004, 'brown')
    torus('Cup rim', (.93, .07, 1.40), .086, .008, 'sage')
    torus('Cup handle', (1.02, .07, 1.34), .046, .012, 'sage', rotation=(math.pi/2, 0, 0))
    for x, height in ((.81, .59), (1.04, .52)):
        cylinder('Spice mill', (x, -.36, 1.23 + height/4), .067, height/2, 'brown')
        cylinder('Mill collar', (x, -.36, 1.22 + height/2), .074, .036, brass)
        h['sphere']('Mill cap', (x, -.36, 1.30 + height/2), (.075, .075, .075), oak)


def range_hood(h, steel, brass, stone):
    box, cylinder = h['box'], h['cylinder']
    # The splashback supports the extractor even on a freestanding range.
    splash = box('Marble splashback', (0, .532, 1.77), (1.76, .05, 1.10), stone, .012)
    map_marble(splash)
    box('Extractor light rail', (0, .06, 2.33), (1.42, .99, .105), steel, .023)
    box('Extractor brass trim', (0, -.436, 2.32), (1.36, .014, .029), brass, .006)
    cap = box('Extractor canopy', (0, .06, 2.52), (1.42, .99, .31), 'cream', .021)
    for vertex in cap.data.vertices:
        if vertex.co.z > 0:
            vertex.co.x *= .42
            vertex.co.y = vertex.co.y * .44 + .261
    cap.data.update()
    box('Extractor chimney', (0, .322, 2.93), (.54, .416, .54), steel, .016)
    for x in (-.43, .43):
        for y in (-.16, .18):
            cylinder('Cooker dial', (x + y*.86, -.602, 1.02), .052, .045, brass,
                     rotation=(math.pi/2, 0, 0))
    cylinder('Enamel saucepan', (.34, .17, 1.365), .18, .24, 'cream')
    cylinder('Saucepan lid', (.34, .17, 1.493), .19, .027, steel)
    cylinder('Lid knob', (.34, .17, 1.535), .048, .057, 'brown')
    box('Pan handle', (.635, .17, 1.43), (.28, .065, .061), 'brown', .029)


def build_modern_kitchen(id, h):
    box, cylinder, torus, curve = (h[k] for k in ('box', 'cylinder', 'torus', 'curve'))
    finish = next(name for name in MODERN_KITCHEN_FINISHES if id.endswith(name))
    front_hex, stone_hex, detail_hex = MODERN_KITCHEN_FINISHES[finish]
    front = h['material']('Modern ' + finish + ' matte cabinetry', front_hex, roughness=.64)
    sage = finish == 'Sage'
    stone = (marble(stone_hex, detail_hex) if sage and not ('WallCabinet' in id or 'Fridge' in id)
             else h['material']('Modern ' + finish + ' stone', stone_hex, roughness=.34))
    brass = h['material']('Champagne brass', 'E3B66F', roughness=.29, metallic=.52)
    steel = h['material']('Satin warm steel', 'B8ADA1', roughness=.35, metallic=.56)
    oak = h['material']('Honey oak', 'D6974B', roughness=.52)
    detail = h['material']('Modern ' + finish + ' stone markings', detail_hex, roughness=.42)
    recess = h['material']('Recessed shadow groove', '343B3C', roughness=.75)
    glass = h['material']('Black induction glass', '202C30', roughness=.19)
    etching = h['material']('Cooktop etched rings', '687578', roughness=.45)

    # Set the front back by the depth of its pull to keep perpendicular
    # cabinet runs flush against the edge of the stone, even at a corner.
    inset = .072 if sage and ('Counter' in id or 'Sink' in id) else 0
    def brass_pull(x, y, z, vertical=False):
        # The interaction rig pairs each handle with its own leaf or drawer.
        name = 'Cabinet handle' if vertical else 'Brass handle'
        dx, dz = (0, .092) if vertical else (.14, 0)
        box(name, (x, y - .038, z), (2*dx + .033, .035, 2*dz + .033), brass, .015)
        for side in (-1, 1):
            box(name, (x + side*dx, y - .016, z + side*dz), (.03, .045, .03), brass, .01)

    def stone_board(name, z, width, depth, y=0, x_offset=0, bevel=.018):
        slab = box(name, (x_offset, y, z), (width, depth, .09), stone, bevel)
        top = z + .045
        if finish == 'Charcoal':
            # Small, deterministic terrazzo chips stay inside the slab edges.
            for i in range(18):
                x = x_offset + (((i * 7) % 19) / 18 - .5) * (width - .16)
                yy = y + (((i * 11) % 19) / 18 - .5) * (depth - .16)
                chip = box('Terrazzo chip', (x, yy, top + .0006),
                           (.025 + (i % 3) * .009, .014 + (i % 2) * .009, .001),
                           detail if i % 3 else 'cream', .004)
                chip.rotation_euler.z = i * .67
        elif sage:
            map_marble(slab)
        else:
            for i in range(3):
                x = x_offset + (i - 1) * width * .25
                bend = min(1, width / .9)
                vein = curve('Fine stone vein', [(x - .11 * bend, y - depth * .41, 0),
                      (x + .03 * bend, y - depth * .13, 0),
                      (x - .05 * bend, y + depth * .16, 0),
                      (x + .13 * bend, y + depth * .41, 0)], .0045, detail)
                vein.scale.z = .1
                vein.location.z = top + .0003

    if 'Sink' in id:
        metal = h['material']('Brushed stainless steel sink', 'A9B4B8', roughness=.29, metallic=.75)
        tap = h['material']('Chrome mixer tap', 'C4CFD2', roughness=.21, metallic=.82)
        if sage:
            metal = h['material']('Antique brass sink', 'BD915C', roughness=.32, metallic=.53)
            tap = brass
            for x in (-.095, .095):
                brass_pull(x, -.574 + inset, .92, True)
        box('Recessed kitchen plinth', (0, .055, .075), (1.64, .91, .15), recess, .012)
        for x in (-.8675, .8675):
            box('Sink cabinet side', (x, .01 + inset/2, .65), (.045, 1.05 - inset, 1.06), front, .012)
        box('Sink cabinet back', (0, .5125, .65), (1.69, .045, 1.06), front, .009)
        box('Sink cabinet bottom', (0, .01 + inset/2, .16), (1.69, 1.005 - inset, .08), front, .009)
        box('Sink door shadow backing', (0, -.521 + inset, .65), (1.75, .016, 1.02), recess, .004)
        for x in (-.437, .437):
            box('Handleless sink cabinet door', (x, -.552 + inset, .625), (.861, .045, 1.02), front, .009)
        box('Recessed sink door pull', (0, -.543 + inset, 1.144), (1.68, .018, .013), recess, .003)
        # Four real slabs leave the basin open, and expose only solid stone as supports.
        stone_board('Thick stone worktop', 1.185, .19, 1.12, x_offset=-.825, bevel=.004)
        stone_board('Thick stone worktop', 1.185, .69, 1.12, x_offset=.575, bevel=.004)
        for y in (-.445, .445):
            stone_board('Thick stone worktop', 1.185, .96, .23, y=y, x_offset=-.25, bevel=.004)

        def rounded_ring(width, depth, radius, z):
            hx, hy = width / 2, depth / 2
            corners = ((hx-radius, hy-radius), (-hx+radius, hy-radius),
                       (-hx+radius, -hy+radius), (hx-radius, -hy+radius))
            return [(-.25 + x + radius * math.cos((corner * 90 + step * 22.5) * math.pi / 180),
                     y + radius * math.sin((corner * 90 + step * 22.5) * math.pi / 180), z)
                    for corner, (x, y) in enumerate(corners) for step in range(5)]

        rings = [rounded_ring(1.02, .72, .06, 1.231), rounded_ring(.94, .64, .05, 1.224),
                 rounded_ring(.80, .50, .075, .99)]
        count = len(rings[0])
        faces = [(ring*count+i, ring*count+(i+1)%count,
                  (ring+1)*count+(i+1)%count, (ring+1)*count+i)
                 for ring in range(2) for i in range(count)]
        faces.append(tuple(range(2*count, 3*count)))
        mesh = bpy.data.meshes.new('Recessed sink bowl')
        mesh.from_pydata([point for ring in rings for point in ring], [], faces)
        mesh.update()
        bowl = bpy.data.objects.new('Recessed sink bowl', mesh)
        bpy.context.collection.objects.link(bowl)
        h['finish'](bowl, 'Recessed sink bowl', metal)
        if sage:
            box('Basin divider', (-.14, 0, 1.104), (.045, .62, .225), metal, .018)
        for drain in ((-.41, .024) if sage else (-.25,)):
            cylinder('Sink drain', (drain, 0, .994), .041, .008, recess)
            torus('Stainless drain rim', (drain, 0, 1.001), .034, .004, metal)
            for dx in (-.013, 0, .013):
                box('Drain strainer slot', (drain+dx, 0, 1.0005), (.003, .032, .001), metal, 0)
        cylinder('Mixer tap base', (-.25, .43, 1.244), .047, .028, tap)
        curve('Curved mixer tap', [(-.25, .43, 1.25), (-.25, .43, 1.57),
              (-.25, .36, 1.66), (-.25, .15, 1.66), (-.25, .10, 1.57)], .023, tap)
        cylinder('Tap aerator', (-.25, .10, 1.564), .025, .028, tap)
        box('Single lever mixer handle', (-.16, .43, 1.32), (.16, .032, .028), tap, .009)
    elif 'Fridge' in id:
        # A hollow carcass keeps the original closed footprint and proportions.
        for x in (-.59, .59):
            box('Built-in fridge housing side', (x, .015, 1.36), (.06, 1.05, 2.56), front, .012)
        box('Built-in fridge housing back', (0, .51, 1.36), (1.24, .06, 2.56), front, .012)
        box('Built-in fridge freezer housing', (0, .015, .42), (1.24, 1.05, .68), front, .012)
        box('Built-in fridge upper housing', (0, .015, 2.48), (1.24, 1.05, .32), front, .012)
        skin = steel if sage else front
        box('Integrated freezer door', (0, -.55, .42), (1.17, .045, .60), skin, .009)
        door = box('Integrated fridge door', (0, -.55, 1.53), (1.17, .045, 1.55), skin, .009)
        box('Over-fridge cabinet door', (0, -.55, 2.48), (1.17, .045, .28), front, .009)
        door_parts = [door]
        if sage:
            for x in (-.292, .292):
                box('Pantry door', (x, -.58, 2.48), (.571, .025, .27), front, .01)
                box('Pantry knob', (x*.27, -.609, 2.45), (.044, .045, .056), brass, .014)
            door_parts.extend([
                box('Steel door seam', (0, -.574, 1.53), (.014, .008, 1.53), recess, .003),
                box('Water dispenser trim', (-.30, -.58, 1.53), (.30, .028, .424), 'silver', .012),
                box('Water dispenser', (-.30, -.597, 1.54), (.262, .018, .356), recess, .009),
                box('Water dispenser tray', (-.30, -.628, 1.36), (.29, .094, .024), steel, .008),
                box('Chilled water spout', (-.30, -.622, 1.65), (.068, .038, .09), steel, .01),
            ])
            for x in (-.075, .075):
                door_parts.append(box('Steel pull', (x, -.615, 1.61), (.039, .058, .76), 'silver', .017))
                for z in (1.27, 1.95):
                    door_parts.append(box('Pull bracket', (x, -.584, z), (.039, .058, .037), steel, .01))
            box('Freezer pull', (0, -.60, .616), (.87, .061, .041), 'silver', .017)
        for z, height in ((.43, .49), (1.54, 1.39)):
            pull = box('Integrated recessed door pull', (.50, -.574, z), (.027, .012, height), recess, .005)
            if z > 1:
                pull.name = 'Fridge door handle'
                door_parts.append(pull)
        add_fridge_interior(h, 1.24, 1.05, .755, 2.305, -.55, -.585, door_parts)
        box('Recessed fridge ventilation plinth', (0, 0, .06), (1.13, .97, .12), recess, .009)
        for z in (.025, .05, .075, .10):
            box('Fridge ventilation grille', (0, -.491, z), (.99, .008, .006), front, .002)
    elif 'Island' in id:
        box('Recessed island plinth', (0, .03, .075), (2.05, .91, .15), recess, .012)
        box('Modern island cabinetry', (0, .01, .65), (2.30, 1.05, 1.06), front, .018)
        box('Island drawer shadow backing', (0, -.521, .65), (2.27, .016, 1.02), recess, .004)
        for x in (-.571, .571):
            for z, height in ((.98, .28), (.655, .33), (.29, .35)):
                box('Handleless island drawer', (x, -.552, z), (1.115, .045, height), front, .009)
                if sage:
                    brass_pull(x, -.574, z)
                    continue
                box('Recessed island drawer pull', (x, -.543, z + height / 2 + .009),
                    (1.06, .018, .013), recess, .003)
        stone_board('Thick stone worktop', 1.185, 2.58, 1.45, .12)
        if sage:
            prepare_island(h, oak, brass)
            return
        for x in (-1.255, 1.255):
            box('Stone waterfall end panel', (x, .12, .60), (.07, 1.45, 1.20), stone, .014)
    elif 'WallCabinet' in id:
        box('Wall backplate', (0, .22, .45), (1.74, .02, .81), front, .005)
        box('Modern cabinet carcass', (0, 0, .45), (1.78, .42, .84), front, .018)
        box('Cabinet door shadow', (0, -.214, .45), (1.75, .012, .81), recess, .004)
        for x in (-.444, .444):
            box('Flat handleless cabinet door', (x, -.239, .46), (.864, .045, .79), front, .009)
        if sage:
            for x in (-.088, .088):
                brass_pull(x, -.261, .24, True)
            box('Under-cabinet diffuser', (0, -.169, .022), (1.55, .077, .035), 'cream', .011)
            # Cups hang behind the doors, on a separate rail under the cabinet.
            cylinder('Cup rail', (0, 0, -.024), .017, 1.39, brass, rotation=(0, math.pi/2, 0))
            for x in (-.66, .66):
                cylinder('Rail post', (x, 0, .012), .018, .092, brass)
            for x, color in zip((-.51, -.17, .17, .51), ('coral', 'gold', 'teal', 'cream')):
                torus('Cup loop', (x, 0, -.071), .061, .016, color, rotation=(0, math.pi/2, 0))
                cylinder('Hanging mug', (x, -.014, -.194), .104, .174, color)
                torus('Mug lip', (x, -.014, -.282), .093, .011, color)
        box('Recessed cabinet finger rail', (0, -.22, .045), (1.67, .03, .025), recess, .006)
    elif 'FloorShelf' in id:
        # A square footprint fits narrow gaps while sharing the counter height/depth.
        box('Recessed kitchen plinth', (0, .055, .075), (.92, .91, .15), recess, .012)
        for x in (-.5075, .5075):
            box('Open shelf side', (x, .01, .65), (.045, 1.05, 1.06), front, .012)
        box('Open shelf back', (0, .5125, .65), (.97, .045, 1.06), front, .009)
        for z in (.13, .65):
            box('Shelf', (0, .01, z), (.97, 1.005, .05), front, .009)
        stone_board('Thick stone worktop', 1.185, 1.12, 1.12)
    elif 'Shelf' in id:
        for z in (.07, .65):
            stone_board('Wall shelf', z, 1.80, .48, -.035)
            for x in (-.61, .61):
                box('Concealed shelf bracket', (x, .17, z - .015), (.06, .09, .10), front, .009)
        box('Wall backplate', (0, .225, .36), (1.75, .055, .70), front, .012)
    else:
        box('Recessed kitchen plinth', (0, .055, .075), (1.64, .91, .15), recess, .012)
        box('Modern base cabinet', (0, .01 + inset/2, .65), (1.78, 1.05 - inset, 1.06), front, .018)
        box('Drawer shadow backing', (0, -.521 + inset, .65), (1.75, .016, 1.02), recess, .004)
        stone_board('Thick stone worktop', 1.185, 1.84, 1.12)
        if 'Counter' in id:
            for z, height in ((.98, .28), (.655, .33), (.29, .35)):
                box('Handleless kitchen drawer', (0, -.552 + inset, z), (1.735, .045, height), front, .009)
                if sage:
                    brass_pull(0, -.574 + inset, z)
                    continue
                box('Recessed drawer pull', (0, -.543, z + height / 2 + .009),
                    (1.68, .018, .013), recess, .003)
        else:
            if sage:
                range_hood(h, steel, brass, stone)
            box('Induction glass plate', (0, -.025, 1.235), (1.36, .83, .014), glass, .018)
            for x in (-.34, .34):
                for y in (-.20, .17):
                    torus('Etched induction zone', (x, y, 1.244), .135, .003, etching)
            for x in (-.12, 0, .12):
                box('Induction touch control', (x, -.365, 1.244), (.028, .025, .002), etching, .005)
            box('Oven black glass face', (0, -.553, .65), (1.735, .045, .94), glass, .018)
            box('Oven control strip', (0, -.58, 1.02), (1.57, .018, .12), 'black', .007)
            box('Oven clock display', (0, -.592, 1.02), (.23, .007, .045), etching, .005)
            box('Oven window', (0, -.579, .59), (1.42, .012, .50), recess, .025)
            box('Oven window reflection', (-.51, -.587, .61), (.022, .004, .28), etching, .006)
            box('Slim oven handle', (0, -.635, .87), (1.24, .075, .045), 'silver', .011)
            for x in (-.53, .53):
                box('Oven handle mount', (x, -.60, .87), (.055, .06, .042), 'silver', .007)
