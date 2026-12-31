"""Café pair. Build the editable cast, portraits and visual review from one source."""

import os
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from cafe_models import HEAD_SCALE, OUTPUT, Model

args = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
folder = Path(os.environ.get('HOUSEHOLD_REVIEW', '/tmp/bp-cafe'))
if not {"mobile", "portraits"}.intersection(args):
    folder.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'NONE'
scene.render.fps = 60


def studio():
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(os.environ.get('CAFE_SAMPLES', '8'))
    scene.cycles.max_bounces = 6
    if not os.environ.get('CAFE_CPU'):
        # The graphics chip renders the hair several times faster.
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        scene.cycles.device = 'GPU'
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = int(os.environ.get('CAFE_PERCENT', '100'))
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Almond')
    scene.world.color = (0.75, 0.61, 0.48)
    # The camera sees the almond wall, the characters get a softer, dimmer sky.
    tree = scene.world.node_tree
    wall = tree.nodes.get('Background')
    wall.inputs[0].default_value = (0.735, 0.59, 0.46, 1)
    sky, seen, pick = (tree.nodes.new('ShaderNode' + k) for k in ('Background', 'LightPath', 'MixShader'))
    sky.inputs[0].default_value = (0.86, 0.76, 0.72, 1)
    sky.inputs[1].default_value = 0.5
    tree.links.new(seen.outputs['Is Camera Ray'], pick.inputs[0])
    tree.links.new(sky.outputs[0], pick.inputs[1])
    tree.links.new(wall.outputs[0], pick.inputs[2])
    tree.links.new(pick.outputs[0], tree.nodes.get('World Output').inputs['Surface'])
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.clip_end = 5000
    for pos, power, color in [
        # Warm key, a bounce from the other side, and two rims from behind.
        ((-6, -5.5, 5.5), 3.0, (1, 0.92, 0.82)),
        ((6, -5, 1), 0.5, (1, 0.86, 0.78)),
        ((6, 4, 5), 2.0, (1, 0.86, 0.7)),
        ((-7, 5, 4), 0.7, (1, 0.93, 0.88)),
    ]:
        bpy.ops.object.light_add(type='SUN')
        lamp = bpy.context.object
        lamp.data.energy = power
        lamp.data.angle = radians(34)
        lamp.data.color = color
        lamp.rotation_euler = Vector(pos).to_track_quat('Z', 'Y').to_euler()


def shot(path, target, span, w, h, yaw=0, tilt=0, transparent=False, far=2250):
    # CAFE_ONLY=evening,smile renders a quick subset while modelling.
    if os.environ.get('CAFE_ONLY') and path.stem not in os.environ['CAFE_ONLY'].split(','):
        return
    cam = scene.camera
    axis = Vector((sin(yaw) * cos(tilt), -cos(yaw) * cos(tilt), sin(tilt)))
    distance = far
    if 'seated' in args:
        cam.data.type = 'PERSP'
        cam.data.lens = 36 * distance / span
    cam.location = Vector(target) + axis * distance
    cam.rotation_euler = (-axis).to_track_quat('-Z', 'Y').to_euler()
    cam.data.ortho_scale = span
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.film_transparent = transparent
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def visible(models, night=False, solo=None, heads=False):
    for model in models:
        for obj in model.collection.objects:
            if obj.type not in ('MESH', 'CURVES'):
                continue
            key = obj.parent.name.split('.')[0]
            is_night = key.startswith('Night ')
            common = key in ('Night Eyes', 'Cup', 'Palm-1')
            obj.hide_render = (
                (not common and is_night != night)
                or (solo is not None and model != solo)
                or (heads and key not in ('Night Head', 'Head', 'Night Eyes'))
            )


def save_studio():
    """Make the two full outfits editable, starting in a full-length camera view."""
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.hide_set(obj.hide_render)
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != 'VIEW_3D':
                continue
            view = area.spaces.active
            view.clip_end = 5000
            view.region_3d.view_distance = 620
            view.region_3d.view_location = (0, 0, 292)
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.color_type = 'VERTEX'
    scene.render.filepath = '//standing.png'
    # Every strand is generated again on each run. With them the file takes half a gigabyte.
    bpy.data.batch_remove([o for o in bpy.data.objects if o.type == 'CURVES' or o.name.startswith(('Stubble', 'Arch'))])
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'residents.blend'), compress=True)


def expression(model, values):
    for obj in model.collection.objects:
        if obj.type == 'MESH' and obj.data.shape_keys:
            for key in obj.data.shape_keys.key_blocks[1:]:
                key.value = values.get(key.name, 0)


def portraits(models):
    OUTPUT.mkdir(exist_ok=True, parents=True)
    # Few samples leave a jagged outline on such a small picture.
    scene.cycles.samples = max(scene.cycles.samples, 128)
    for model in models:
        visible(models, solo=model, heads=True)
        expression(model, {'Smile': 0.72, 'CheekLift': 0.58, 'BrowLift': 0.48})
        shot(
            OUTPUT / (model.name.lower() + '-face.png'),
            (model.rig['Body'].location.x, 0, model.eye + (5 if model.small else 3) * HEAD_SCALE * 18 / 23),
            108 * HEAD_SCALE,
            240,
            240,
            0.11 if model.small else -0.11,
            0.04,
            True,
        )


def turnarounds(models):
    """Keep the same camera scale and floor line across both character sheets."""
    visible(models)
    for model in models:
        model.rig['Body'].location.x = 0
        scene.collection.children.unlink(model.collection)
    for model in models:
        views = []
        for i, angle in enumerate((0, pi / 4, pi / 2, pi)):
            view = bpy.data.objects.new(model.name + ' view', None)
            view.instance_type = 'COLLECTION'
            view.instance_collection = model.collection
            view.location.x = (i - 1.5) * 195
            view.rotation_euler.z = angle
            scene.collection.objects.link(view)
            views.append(view)
        shot(folder / (model.name.lower() + '-views.png'), (0, 0, 292), 800, 1440, 1120)
        for view in views:
            bpy.data.objects.remove(view, do_unlink=True)


def tailor(model):
    """Sew the sleeves on: both cloths swell towards the armhole and share one seam."""
    from mathutils.bvhtree import BVHTree

    bpy.context.view_layer.update()
    for night in (False, True):
        body = max((o for o in model.collection.objects
                    if o.name.startswith(('Jersey', 'Open coat')) and o.parent.name.startswith('Night') == night),
                   key=lambda o: len(o.data.vertices))
        reach = 11 if body.name.startswith('Jersey') else 9
        sleeves = [o for o in model.collection.objects
                   if o.name.startswith('Dolman') and o.parent.name.startswith('Night') == night]
        trees = {}
        for o in (body, *sleeves):
            points = [o.matrix_world @ v.co for v in o.data.vertices]
            trees[o] = BVHTree.FromPolygons(points, [tuple(p.vertices) for p in o.data.polygons]), points
        moves = []
        for o, others in ((body, sleeves), *((s, [body]) for s in sleeves)):
            turn = o.matrix_world.to_quaternion()
            for v, p in zip(o.data.vertices, trees[o][1]):
                push = 0
                for other in others:
                    _, _, _, far = trees[other][0].find_nearest(p, reach)
                    if far is not None:
                        push += (reach - far) ** 2 / reach * 0.24 - 0.85 * 2.718 ** (-((far / 0.75) ** 2))
                if push:
                    moves.append((v, o.matrix_world.inverted() @ (p + turn @ v.normal * push)))
        for v, co in moves:
            v.co = co


def busts(models):
    """Head and shoulders of one character under a film light, day and night."""
    for lamp, (power, spread) in zip([o for o in scene.objects if o.type == 'LIGHT'], [(4.5, 25), (0.7, 60), (1.4, 34), (4.4, 24)]):
        lamp.data.energy, lamp.data.angle = power, radians(spread)
    next(o for o in scene.objects if o.type == 'LIGHT').data.color = (1, 0.92, 0.82)
    # The last rim is a cool evening window behind the warm key.
    lamp.data.color = (0.62, 0.78, 1)
    scene.world.node_tree.nodes['Background.001'].inputs[1].default_value = 0.3
    wall = scene.world.node_tree.nodes['Background'].inputs[0]
    scene.camera.data.type = 'PERSP'
    for model in models:
        m = model.small
        # Her light is softer than his.
        scene.world.node_tree.nodes['Background.001'].inputs[1].default_value = 0.44 if m else 0.32
        wall.default_value = (0.36, 0.31, 0.28, 1) if m else (0.17, 0.1, 0.062, 1)
        pose(model, seated=False)
        model.rig['Chest'].rotation_euler = (0, -0.03 if m else 0.03, 0.2 if m else -0.2)
        model.rig['Head'].rotation_euler = (0, 0.07 if m else -0.06, 0.02 if m else -0.02)
        tailor(model)
        x = model.rig['Body'].location.x
        for night in (False, True):
            visible(models, night, solo=model)
            for name, values in [
                ('calm', {'Smile': 0.3, 'CheekLift': 0.12, 'BrowLift': 0.05}),
                ('smile', {'Smile': 0.58, 'CheekLift': 0.38, 'BrowLift': 0.24, 'PartLips': 0.36} if m else {'Smile': 0.98, 'CheekLift': 0.85, 'BrowLift': 0.32}),
            ]:
                expression(model, values)
                span = 170 if m else 190
                scene.camera.data.sensor_width = 36
                scene.camera.data.lens = 36 * 900 / span
                shot(folder / f'{model.name.lower()}-{"night" if night else "day"}-{name}.png', (x, 0, model.eye - 14), span, 800, 800, 0, 0.02, far=900)


def place_bench():
    for location, size, tint in [
        ((0, 136, 56), (1250, 412, 114), (0.47, 0.367, 0.286, 1)),
        ((0, 0, -5), (2400, 2400, 10), (0.60, 0.525, 0.43, 1)),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=location)
        block = bpy.context.object
        block.dimensions = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        edge = block.modifiers.new('Soft edge', 'BEVEL')
        edge.width, edge.segments = 2, 4
        mat = bpy.data.materials.new('Travertine')
        mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = tint
        block.data.materials.append(mat)


def pose(model, seated=True):
    """Studio seat with a two-handed grip, or a relaxed stand with the weight on one leg."""
    from cafe_models import smooth, xyz
    from mathutils import Matrix, Quaternion

    m, rig = model.small, model.rig
    height = (141 if m else 145) if seated else model.hip - 3
    root = rig['Body']
    # Standing, both lean towards each other. The outer leg stays relaxed.
    lean = -1 if m else 1
    root.location = ((69 if m else -65), 25 if m else 0, height + 3) if seated else (lean * -92 + lean * 9, 0, height + 2)
    # A paper cup belongs only to the comparison setup. In the room props attach at runtime.
    cup = (0, 104 if m else 105, 199 if m else 185)
    model.at('Body', (cup[0], cup[1], cup[2] - height + model.hip))
    if seated:
        model.loft(
            'Cup body',
            'e7dac7',
            [(-23, 12.4, 12.4), (-22, 12.9, 12.9), (19, 16.3, 16.3), (21, 16.4, 16.4), (21.5, 15, 15)],
            n=40,
        )
        model.loft('Lid', 'faf3e6', [(19, 16.4, 16.4), (20, 17.4, 17.4), (23, 17, 17), (24, 16, 16)], n=40)
        model.loft('Band', 'd4b895', [(-13, 13.8, 13.8), (-12, 14, 14), (3, 15.2, 15.2), (4, 15, 15)], n=40)
    for s in (-1, 1):
        t = str(s)
        # Bend the same continuous sleeve/trouser meshes as the room's three-joint skin.
        for leg in (False, True):
            upper = rig[('Thigh' if leg else 'Sleeve') + t]
            lower = rig[('Shin' if leg else 'Forearm') + t]
            end = rig['Foot' + t if leg else ('Cup' if s > 0 else 'Palm-1')]
            a, b = lower.location.copy(), end.location.copy()
            base = Vector(upper['pivot']) + Vector((0, 0, height - model.hip))
            if not leg and seated:
                drop = Vector((s * 0.2, 0, 0 if m else -12))
                upper.location += drop
                base += drop
            if not seated and leg:
                free = s == -lean
                foot = xyz((s * (31 if m else 36) + (-lean * 15 if free else -lean * 8), 26 if free else -4, 18))
                pole = xyz((s * 44, 90, 150))
                orient = Quaternion((0, 0, 1), s * (0.62 if free else 0.14))
            elif not seated:
                relaxed = s == lean
                foot = xyz(((s * (59 if m else 70)), 25 if relaxed else 13, model.hip - (18 if relaxed else 26)))
                pole = xyz((s * 118, -70, model.hip + 70))
                orient = Quaternion((0, 0, 1), s * 0.42) @ Quaternion((1, 0, 0), -0.18)
                if not relaxed and m:
                    # Her free hand rests on the hip.
                    foot = xyz((s * 60, 12, model.hip + 12))
                    pole = xyz((s * 190, -70, model.hip - 60))
                    orient = Quaternion((0, 1, 0), s * 0.9) @ Quaternion((0, 0, 1), s * 0.9)
                elif not relaxed:
                    # His free hand slips into the trouser pocket.
                    foot = xyz((s * 57, 14, model.hip - 6))
                    pole = xyz((s * 170, -70, model.hip + 50))
                    orient = Quaternion((0, 1, 0), s * 0.35) @ Quaternion((0, 0, 1), s * 0.5)
            elif leg:
                foot = xyz(
                    (
                        (-3 if s < 0 else 62) if m else s * 45,
                        133 if m else 132,
                        34 if m and s > 0 else 20 if m else 18,
                    )
                )
                pole = xyz((s * (20 if m else 57), 119, 123 if m else 144))
                yaw = (0.08 if s < 0 else 0.98) if m else s * 1.06
                orient = Quaternion((0, 0, 1), yaw) @ Quaternion(
                    (1, 0, 0), 0.34 if m and s > 0 else 0.05 if m else 0
                )
            else:
                foot = xyz((s * 19.4, cup[1] + 6, cup[2] - 6 - s * 1.1))
                pole = xyz((s * (45 if m else 67), 47, 182 if m else 190))
                orient = Matrix(((0.6, 0, s * 0.8), (-s * 0.8, 0, 0.6), (0, -1, 0))).to_quaternion()
            axis = foot - base
            along = (axis.length**2 + a.length**2 - b.length**2) / (2 * axis.length)
            axis.normalize()
            orthogonal = (pole - base) - axis * (pole - base).dot(axis)
            elbow = base + axis * along + orthogonal.normalized() * max(0, a.length**2 - along**2) ** 0.5
            rotation = a.rotation_difference(elbow - base)
            fold = b.rotation_difference(rotation.inverted() @ (foot - elbow))
            upper.rotation_euler = rotation.to_euler()
            lower.rotation_euler = fold.to_euler()
            end.rotation_euler = ((rotation @ fold).inverted() @ orient).to_euler()
            for piece in upper.children:
                if piece.type != 'MESH':
                    continue
                for v in piece.data.vertices:
                    local = v.co + piece.location - a
                    weight = smooth(abs(local.z) / (35 if leg else 27 if m else 31))
                    offset = fold @ local if local.z < 0 else local
                    v.co = (Quaternion().slerp(fold, 0.5) @ local).lerp(offset, weight) + a - piece.location
            if not leg and seated:
                for piece in end.children:
                    if piece.type == 'MESH' and 'Digit' in piece.data.attributes:
                        order, thumb = (piece.data.attributes[k].data for k in ('Digit', 'Opposed'))
                        for v, digit, opposed in zip(piece.data.vertices, order, thumb):
                            depth = max(0, -v.co.z - 2) * (1 - opposed.value)
                            v.co.x -= s * (0.017 + digit.value * 0.0026) * depth**2
    for piece in rig[model.top].children:
        if piece.type == 'MESH' and seated:
            for v in piece.data.vertices:
                v.co.z += (
                    (42 if m else 61) * max(0, (123 - v.co.z) / 161) * (0.18 + 0.82 * smooth((27 - v.co.y) / 52))
                )


models = []
for small in (False, True):
    # CAFE_WHO=alex or mia builds one character for a quick look.
    if os.environ.get('CAFE_WHO', name := 'mia' if small else 'alex') != name:
        continue
    model = Model(small, lite='mobile' in args)
    models.append(model)
    # Night-only looks skip the hair under the hat.
    wanted = os.environ.get('CAFE_ONLY', 'day').split(',')
    if not all('-night-' in shot_ for shot_ in wanted):
        model.face(False)
    model.face(True)
    model.eyes()
    if 'heads' not in args and 'portraits' not in args:
        model.body()
    if 'mobile' in args:
        # `mobile alex` and `mobile mia` can run side by side.
        model.mobile(model.name.lower() in args or not {'alex', 'mia'}.intersection(args))
    else:
        model.rig['Body'].location.x = (
            (72 if model.small else -72) if 'heads' in args else (103 if model.small else -101)
        )
if 'mobile' not in args:
    studio()
    if 'portraits' in args:
        portraits(models)
    elif 'turnarounds' in args:
        turnarounds(models)
    elif 'heads' in args:
        for model in models:
            model.rig['Body'].location.z -= model.eye
        visible(models)
        shot(folder / 'rear.png', (0, 0, -1), 296, 1008, 460, pi)
        for model in models:
            visible(models, solo=model)
            shot(
                folder / (model.name.lower() + '-quarter.png'),
                (model.rig['Body'].location.x, 0, 4),
                142,
                520,
                520,
                0.72 if model.small else -0.72,
            )
            shot(
                folder / (model.name.lower() + '-side.png'),
                (model.rig['Body'].location.x, 0, 4),
                142,
                520,
                520,
                pi / 2,
            )
        for night in (False, True):
            for model in models:
                visible(models, night, solo=model)
                if night:
                    shot(
                        folder / (model.name.lower() + '-night-quarter.png'),
                        (model.rig['Body'].location.x, 0, 4),
                        142,
                        520,
                        520,
                        0.72 if model.small else -0.72,
                    )
                    shot(
                        folder / (model.name.lower() + '-night-side.png'),
                        (model.rig['Body'].location.x, 0, 4),
                        142,
                        520,
                        520,
                        pi / 2,
                    )
                    for name, yaw in (('back', pi), ('rear', -2.4 if not model.small else 2.4)):
                        shot(folder / f'{model.name.lower()}-night-{name}.png', (model.rig['Body'].location.x, 0, 4), 142, 520, 520, yaw)
            visible(models, night)
            shot(folder / ('evening.png' if night else 'faces.png'), (0, 0, -1), 296, 1008, 460)
        for name, values in [
            ('half', {'Smile': 0.5, 'CheekLift': 0.425, 'BrowLift': 0.3}),
            ('smile', {'Smile': 0.75, 'CheekLift': 0.6375, 'BrowLift': 0.46, 'PartLips': 0.54}),
            ('full', {'Smile': 1, 'CheekLift': 0.85, 'BrowLift': 0.6, 'PartLips': 0.72}),
            ('blink', {'Blink': 1}),
        ]:
            for model in models:
                expression(model, values)
            shot(folder / (name + '.png'), (0, 0, -1), 296, 1008, 460)
    elif 'bust' in args:
        busts(models)
    elif 'seated' in args:
        for model in models:
            pose(model)
            m = model.small
            # A shared joke: she looks up at him and he leans in.
            expression(model, {'Smile': 0.62, 'CheekLift': 0.5, 'BrowLift': 0.45 if m else 0.2, 'PartLips': 0.42 if m else 0.1})
            model.rig['Chest'].rotation_euler = (0, 0.035 if m else 0.045, -0.05 if m else 0.05)
            model.rig['Head'].rotation_euler = (-0.04 if m else 0.05, -0.10 if m else 0.08, -0.26 if m else 0.24)
        visible(models)
        place_bench()
        shot(folder / 'cafe.png', (0, 0, 229), 564, 800, 1128, tilt=-0.047)
    elif 'relaxed' in args:
        for model in models:
            m = model.small
            pose(model, seated=False)
            expression(model, {'Smile': 0.55, 'CheekLift': 0.45, 'BrowLift': 0.4 if m else 0.15, 'PartLips': 0.4 if m else 0})
            model.rig['Chest'].rotation_euler = (0, -0.055 if m else 0.05, -0.1 if m else 0.12)
            model.rig['Head'].rotation_euler = (-0.05 if m else 0.06, 0.17 if m else -0.13, -0.27 if m else 0.3)
            tailor(model)
        visible(models)
        shot(folder / 'relaxed.png', (0, 0, 292), 620, 832, 1240)
        for model in models:
            x, tag = model.rig['Body'].location.x, model.name.lower()
            shot(folder / (tag + '-torso.png'), (x, 0, model.hip + 80), 270, 700, 900)
            shot(folder / (tag + '-legs.png'), (x, 0, 140), 330, 700, 900)
            shot(folder / (tag + '-hand.png'), (x - 68, 0, model.hip - 30), 90, 560, 560, -0.5)
            shot(folder / (tag + '-shoes.png'), (x, 0, 40), 150, 760, 480, 0.35, 0.12)
    else:
        visible(models)
        shot(folder / 'standing.png', (0, 0, 292), 620, 832, 1240)
        if 'save' in args:
            save_studio()
