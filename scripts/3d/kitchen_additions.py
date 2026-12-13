"""Kitchen storage, counter seating, mixers, dining chairs and cozy living-room pieces."""
import math
import bpy
from modern_kitchen import MODERN_KITCHEN_FINISHES

KITCHEN_ADDITION_IDS = {
    'kitchenWallCabinetSage', 'kitchenWallCabinetOak', 'kitchenWallCabinetGlass',
    'kitchenIsland', 'kitchenBarStoolOak', 'kitchenBarStoolMetal',
    'kitchenBarStoolVelvet', 'kitchenMixerStand', 'kitchenMixerHand',
    'kitchenChairWindsor', 'kitchenChairMint', 'kitchenChairUpholstered',
    'kitchenChairBistro', 'chairRockingOak', 'livingFireplaceCream',
}


def build_kitchen_addition(id, h):
    box, sphere, cylinder, torus, curve = (h[k] for k in ('box', 'sphere', 'cylinder', 'torus', 'curve'))

    def handle(x, y, z, width=.19, color='gold'):
        box('Cabinet handle', (x, y, z), (width, .05, .035), color, .012)

    def splayed_legs(seat_height, color, spread=.30):
        for x in (-1, 1):
            for y in (-1, 1):
                curve('Splayed chair leg', [(x * spread, y * spread, .03), (x * spread * .80, y * spread * .80, seat_height)], .033, color)

    if id.startswith('kitchenWallCabinet'):
        glass = id == 'kitchenWallCabinetGlass'
        sage = id == 'kitchenWallCabinetSage'
        color = h['material']('Modern Sage matte cabinetry', MODERN_KITCHEN_FINISHES['Sage'][0], .64) if sage else 'wood'
        width, depth, height = 1.72, .47, 1.00
        box('Cabinet back', (0, .19, .54), (width, .10, height), color, .04)
        for x in (-width / 2, width / 2):
            box('Cabinet side', (x, 0, .54), (.10, depth, height), color, .022)
        for z in (.05, 1.03):
            box('Cabinet top and bottom', (0, 0, z), (width + .10, depth, .10), color, .025)
        if glass:
            box('Display cabinet backing', (0, .127, .54), (1.59, .018, .88), 'blue', .01)
            box('Center display shelf', (0, -.01, .52), (1.61, .41, .04), 'wood', .01)
            for x in (-.46, .42):
                for z in (.10, .55):
                    for i in range(3):
                        cylinder('Stacked porcelain plate', (x, -.04, z + .04 + i * .025), .17, .021, 'cream')
                    torus('Plate rim', (x, -.04, z + .11), .14, .011, 'cream')
            for x in (-.85, 0, .85):
                box('Glass door mullion', (x, -.245, .54), (.055, .06, .93), 'wood', .012)
            for z in (.08, 1.0):
                box('Glass door rail', (0, -.245, z), (1.72, .06, .055), 'wood', .012)
            for x in (-.61, .21):
                highlight = box('Glass door reflection', (x, -.257, .76), (.025, .012, .29), 'cream', .008)
                highlight.rotation_euler.y = -.17
            handle(-.11, -.29, .50, .09)
            handle(.11, -.29, .50, .09)
        else:
            for x in (-.43, .43):
                box('Wall cabinet door', (x, -.255, .54), (.81, .07, .92), color, .035)
                if id == 'kitchenWallCabinetOak':
                    box('Oak door panel border', (x, -.297, .55), (.66, .026, .75), 'paper', .02)
                    box('Inset oak door panel', (x, -.315, .55), (.56, .015, .64), 'wood', .015)
                if sage:
                    box('Cabinet handle', (x / 4, -.319, .295), (.04, .065, .22), 'gold', .016)
                else:
                    handle(x / 3, -.341, .40, .12)

    elif id == 'kitchenIsland':
        box('Island recessed plinth', (0, 0, .075), (1.78, .88, .15), 'wood', .035)
        box('Sage island cabinetry', (0, 0, .60), (1.98, 1.04, .99), 'sage', .07)
        box('Thick stone worktop', (0, -.06, 1.16), (2.30, 1.30, .14), 'cream', .045)
        for x in (-.51, .51):
            box('Island drawer', (x, -.546, .91), (.93, .05, .24), 'sage', .02)
            box('Island cupboard door', (x, -.546, .45), (.93, .05, .61), 'sage', .025)
            handle(x, -.595, .91, .22)
            handle(x / 2, -.595, .65, .14)
        box('Chopping board', (.60, .22, 1.26), (.49, .34, .045), 'wood', .045)
        box('Board handle', (.90, .22, 1.26), (.15, .13, .035), 'wood', .025)
        cylinder('Cream countertop bowl', (-.61, .10, 1.29), .15, .12, 'white')
        torus('Bowl rim', (-.61, .10, 1.36), .14, .02, 'white')
        sphere('Green apple', (-.61, .10, 1.39), (.08, .08, .085), 'green')

    elif id.startswith('kitchenBarStool'):
        if id == 'kitchenBarStoolOak':
            oak = h['material']('Smoked oak', '815135', roughness=.49)
            leather = h['material']('Espresso leather', '49352B', roughness=.55)
            for side in (-1, 1):
                for edge in (-1, 1):
                    leg = box('Tapered oak leg', (side*.238, edge*.238, .43), (.067, .067, .85), oak, .016)
                    leg.rotation_euler = (edge*.119, -side*.119, 0)
                    for vertex in leg.data.vertices:
                        if vertex.co.z < 0:
                            vertex.co.x *= .75
                            vertex.co.y *= .75
                box('Oak foot rest', (0, side*.253, .31), (.51, .044, .053), oak, .012)
                box('Oak cross rail', (side*.253, 0, .31), (.044, .51, .053), oak, .012)
            box('Seat apron', (0, 0, .81), (.534, .534, .09), oak, .034)
            box('Rounded bar stool seat', (0, 0, .91), (.64, .62, .144), leather, .062)
        elif id == 'kitchenBarStoolMetal':
            cylinder('Wide stool base', (0, 0, .055), .31, .11, 'silver')
            cylinder('Pedestal stool stem', (0, 0, .47), .047, .78, 'silver')
            torus('Circular footrest', (0, 0, .29), .24, .020, 'silver')
            cylinder('Mint bar stool seat', (0, 0, .91), .32, .14, '80B8AD')
            torus('Mint piping', (0, 0, .924), .318, .009, 'DDE9CD')
            box('Low mint stool back', (0, .25, 1.09), (.56, .11, .28), '80B8AD', .09)
        else:
            splayed_legs(.87, 'gold', .29)
            for x in (-.245, .245):
                box('Bar stool foot rail', (x, 0, .30), (.035, .51, .035), 'gold', .010)
            for y in (-.245, .245):
                box('Bar stool cross rail', (0, y, .31), (.51, .035, .035), 'gold', .010)
            cylinder('Rounded bar stool seat', (0, 0, .91), .32, .12, 'DB8997')
            torus('Velvet piping', (0, 0, .937), .317, .009, 'F9CFB4')
            box('Velvet bar stool back', (0, .255, 1.13), (.57, .15, .39), 'DB8997', .10)
            for x in (-.19, .19):
                cylinder('Back support', (x, .255, .96), .018, .33, 'gold')

    elif id == 'kitchenMixerStand':
        box('Mixer rounded base', (0, 0, .07), (.78, .51, .13), 'pink', .09)
        box('Mixer upright motor stand', (.24, .10, .37), (.24, .32, .59), 'pink', .09)
        box('Mixer motor head', (-.035, .08, .68), (.73, .32, .23), 'pink', .10)
        box('Mixer silver nose band', (-.36, .08, .68), (.045, .32, .18), 'silver', .02)
        cylinder('Mixing bowl base', (-.20, -.025, .18), .21, .14, 'silver')
        sphere('Mixing bowl', (-.20, -.025, .25), (.245, .22, .17), 'silver')
        cylinder('Bowl opening', (-.20, -.025, .353), .19, .016, 'grey')
        torus('Mixing bowl rim', (-.20, -.025, .36), .21, .020, 'silver')
        cylinder('Whisk spindle', (-.20, -.025, .49), .016, .24, 'silver')
        for a in (0, math.pi / 2):
            curve('Whisk wire', [(-.20 + .07 * math.cos(a), -.025 + .07 * math.sin(a), .49), (-.20, -.025, .34), (-.20 - .07 * math.cos(a), -.025 - .07 * math.sin(a), .49)], .006, 'silver')
        handle(.25, -.072, .53, .10, 'silver')
        box('Mixer speed markings', (.22, -.072, .58), (.09, .006, .018), 'cream', .004)

    elif id == 'kitchenMixerHand':
        box('Hand mixer motor housing', (0, 0, .46), (.56, .28, .26), 'teal', .11)
        grip = torus('Mixer carry handle', (0, 0, .64), .13, .03, 'teal', rotation=(math.pi / 2, 0, 0))
        grip.scale.x = 1.55
        box('Hand mixer speed switch', (.13, -.015, .685), (.10, .06, .035), 'cream', .012)
        for x in (-.12, .12):
            cylinder('Beater shaft', (x, -.015, .23), .012, .29, 'silver')
            for a in (0, math.pi / 2):
                curve('Beater loop', [(x + .055 * math.cos(a), -.015 + .055 * math.sin(a), .20), (x + .06 * math.cos(a), -.015 + .06 * math.sin(a), .08), (x, -.015, .04), (x - .06 * math.cos(a), -.015 - .06 * math.sin(a), .08), (x - .055 * math.cos(a), -.015 - .055 * math.sin(a), .20)], .006, 'silver')
        for x in (-.17, -.09, -.01):
            box('Mixer ventilation slot', (x, -.144, .46), (.028, .009, .095), 'sage', .008)

    elif id.startswith('kitchenChair'):
        padded = id == 'kitchenChairUpholstered'
        metal = id == 'kitchenChairMint'
        color = 'cream' if padded else 'teal' if metal else 'wood'
        splayed_legs(.55, 'silver' if metal else 'wood')
        cylinder('Dining chair seat', (0, 0, .59), .36, .13, color).scale.y = .89
        if id == 'kitchenChairWindsor':
            for x in (-.26, -.13, 0, .13, .26):
                cylinder('Windsor back spindle', (x, .26, .97), .018, .65, 'wood')
            curve('Curved Windsor crest', [(-.35, .26, 1.23), (-.20, .29, 1.34), (0, .30, 1.38), (.20, .29, 1.34), (.35, .26, 1.23)], .040, 'wood')
        elif id == 'kitchenChairBistro':
            curve('Bentwood outer back', [(-.31, .25, .55), (-.31, .29, 1.15), (0, .34, 1.39), (.31, .29, 1.15), (.31, .25, .55)], .032, 'wood')
            curve('Bentwood inner back', [(-.16, .28, .67), (-.16, .31, 1.04), (0, .33, 1.18), (.16, .31, 1.04), (.16, .28, .67)], .021, 'wood')
            torus('Chair leg brace', (0, 0, .25), .25, .016, 'wood')
        else:
            for x in (-.25, .25):
                cylinder('Dining chair back support', (x, .27, .91), .022, .68, 'silver' if metal else 'wood')
            back = box('Rounded dining chair back', (0, .28, 1.05), (.67, .19 if padded else .12, .59), color, .10)
            back.rotation_euler.x = -.08
            if padded:
                for x in (-.13, .13):
                    sphere('Upholstery button', (x, .190, 1.05), (.020, .014, .020), 'paper')

    elif id == 'chairRockingOak':
        for x in (-.34, .34):
            curve('Curved rocking runner', [(x, -.72, .16), (x, -.38, .065), (x, 0, .04), (x, .43, .08), (x, .76, .19)], .045, 'wood')
            for y in (-.24, .25):
                cylinder('Rocker seat support', (x, y, .30), .032, .48, 'wood')
            box('Rocking chair armrest', (x, -.045, .83), (.105, .73, .094), 'D69F65', .035)
            cylinder('Armrest post', (x, -.27, .68), .026, .29, 'wood')
            curve('Rocker back side', [(x, .27, .53), (x, .33, 1.30)], .038, 'wood')
        box('Oak rocker seat', (0, 0, .55), (.72, .71, .11), 'wood', .055)
        box('Soft sage seat pad', (0, -.035, .625), (.64, .64, .13), 'A0BCA7', .08)
        for x in (-.123, .123):
            sphere('Honey tuft', (x, .258, .972), (.027,.012,.027), 'E5AD61')
        # Follow the spindle slope, leaving the full pad available for landing.
        pillow = box('Rocker back pillow', (0, .323, .95), (.56, .128, .53), 'cream', .08)
        pillow.rotation_euler.x = -.075
        for x in (-.22, -.11, 0, .11, .22):
            curve('Rocker back spindle', [(x, .28, .61), (x, .36, .70), (x, .407, .96),
                                          (x, .39, 1.18), (x, .33, 1.28)], .017, 'wood')
        curve('Rocker crest', [(-.35, .33, 1.27), (0, .35, 1.38), (.35, .33, 1.27)], .045, 'wood')

    elif id == 'livingFireplaceCream':
        box('Stone hearth', (0, -.065, .06), (1.77, .77, .12), 'paper', .045)
        box('Fireplace rear wall', (0, .19, .74), (1.52, .18, 1.28), 'cream', .025)
        box('Dark firebox recess', (0, .087, .53), (.99, .025, .80), 'dark', .035)
        for x in (-.64, .64):
            box('Cream stone pillar', (x, -.025, .70), (.26, .41, 1.22), 'cream', .035)
            for i in (-1, 0, 1):
                box('Fluted column', (x+i*.066,-.228,.648), (.048,.029,.892), 'F7E7C8', .014)
            box('Limestone foot', (x,-.039,.176), (.304,.46,.107), 'F5DEC0', .024)
        box('Fireplace arch lintel', (0, -.025, 1.16), (1.52, .41, .21), 'cream', .035)
        box('Broad fireplace mantel', (0, -.045, 1.37), (1.79, .59, .13), 'DCAC73', .055)
        for i in range(13):
            a = math.pi*i/12
            key = box('Arched fire surround', (.49*math.cos(a),-.061,.774+.307*math.sin(a)),
                      (.157,.33,.15), 'F9E8C8' if i != 6 else 'EDC593', .019)
            key.rotation_euler.y = math.pi/2-a
        box('Mantel trim', (0, -.065, 1.27), (1.63, .49, .08), 'paper', .025)
        for y, a in ((-.16, .10), (-.035, -.12)):
            log = cylinder('Firewood log', (0, y, .22), .07, .75, 'brown', rotation=(0, math.pi / 2, a))
            for x in (-.37, .37):
                cylinder('Log end grain', (x, y, .22), .048, .016, 'wood', rotation=(0, math.pi / 2, 0))
        def fire_material(name, color):
            mat = h['material'](name, color)
            shader = mat.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Emission Color'].default_value = (*mat.diffuse_color[:3], 1)
            shader.inputs['Emission Strength'].default_value = .8
            tint = mat.node_tree.nodes.new('ShaderNodeVertexColor')
            tint.layer_name = 'Flame softness'
            mat.node_tree.links.new(tint.outputs['Color'], shader.inputs['Base Color'])
            mat.node_tree.links.new(tint.outputs['Alpha'], shader.inputs['Alpha'])
            mat.surface_render_method = 'DITHERED'
            mat.use_backface_culling = True
            return mat

        amber = fire_material('Amber outer flame', 'FF7729')
        gold = fire_material('Golden inner flame', 'FFD06B')
        # Broad overlapping roots feed slender, curling tips; the two hotter
        # tongues sit forward of the amber layer so both read at room scale.
        for x, depth, height, width, curl, glow in (
                (-.205, .13, .40, .91, -.085, amber), (0, .13, .54, 1.08, .085, amber),
                (.21, .13, .44, .92, -.075, amber), (-.115, .203, .29, .78, .06, gold),
                (.115, .208, .34, .76, -.055, gold)):
            vertices = []
            rings = [(0, .075), (.08, .11), (.18, .135), (.30, .14), (.43, .125),
                     (.56, .10), (.68, .074), (.79, .049), (.88, .027), (.95, .011), (1, .001)]
            sides = 24
            for t, radius in rings:
                for i in range(sides):
                    a = i * math.tau / sides
                    bend = curl * (t * t - .45 * math.sin(math.tau * t))
                    r = radius * width * (1.22 - .42 * t)
                    vertices.append((x + bend + r * math.cos(a), -depth + r * .43 * math.sin(a), .25 + t * height))
            faces = [(r * sides + i, r * sides + (i + 1) % sides, (r + 1) * sides + (i + 1) % sides, (r + 1) * sides + i)
                     for r in range(len(rings) - 1) for i in range(sides)]
            faces += [tuple(range(sides - 1, -1, -1)), tuple(range((len(rings) - 1) * sides, len(rings) * sides))]
            mesh = bpy.data.meshes.new('Soft teardrop flame')
            mesh.from_pydata(vertices, [], faces)
            mesh.update()
            colors = mesh.color_attributes.new(name='Flame softness', type='FLOAT_COLOR', domain='POINT')
            for r, (t, _) in enumerate(rings):
                fade = max(0, min(1, (t - .55) / .45))
                alpha = .86 * (1 - fade * fade * (3 - 2 * fade))
                for i in range(sides):
                    colors.data[r * sides + i].color = (1, .32 - .18 * t, .055 - .045 * t, alpha)
            obj = bpy.data.objects.new('Soft teardrop flame', mesh)
            bpy.context.collection.objects.link(obj)
            h['finish'](obj, obj.name, glow)
            for face in mesh.polygons:
                face.use_smooth = True
        # Soft grate projections on the stone lip for renderers without shadow maps.
        # Vertex alpha fades outward from each iron bar and toward the lip.
        verts, faces, opacity = [], [], []
        for x in (-.39, -.20, 0, .20, .39):
            start = len(verts)
            for t in (0, .3, .75, 1):
                for side, weight in ((-1, 0), (-.35, .8), (0, 1), (.35, .8), (1, 0)):
                    verts.append((x * (1 + .50 * t) + side * (.016 + .037 * t),
                                  -.312 - .099 * t, .1215))
                    opacity.append(.52 * weight * (1 - t))
            for row in range(3):
                for col in range(4):
                    k = start + row * 5 + col
                    faces.append((k, k + 5, k + 6, k + 1))
        mesh = bpy.data.meshes.new('Grate penumbra')
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        colors = mesh.color_attributes.new(name='Flame softness', type='FLOAT_COLOR', domain='POINT')
        for vertex, alpha in zip(colors.data, opacity):
            vertex.color = (.015, .007, .003, alpha)
        shadow = bpy.data.objects.new('Grate penumbra', mesh)
        bpy.context.collection.objects.link(shadow)
        h['finish'](shadow, shadow.name, fire_material('Grate shadow fade', '100900'))
        for x in (-.39, -.20, 0, .20, .39):
            box('Fireplace grate bar', (x, -.31, .23), (.024, .026, .21), 'dark', .008)
        box('Fireplace grate rail', (0, -.31, .28), (.89, .026, .025), 'dark', .008)
    else:
        raise ValueError('Missing kitchen addition builder: ' + id)
